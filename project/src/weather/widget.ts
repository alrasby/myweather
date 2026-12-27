import { readCacheFile } from "@/weather/api";
import { moonState } from "@/weather/astro";
import { dayKey, formatDayLabel, formatPercent, formatTemp, formatWind, placeTitle } from "@/weather/format";
import { t, weatherKey } from "@/weather/i18n";
import { localeFor } from "@/weather/locale";
import type { Lang, Place, TempUnit, WeatherBundle, WindUnit } from "@/weather/types";

export function widgetIcon(code: number, isDay = true): string {
  if (code === 0) return isDay ? "sun" : "moon";
  if (code === 1 || code === 2) return isDay ? "partly" : "partly-night";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  return "cloud";
}

function citySnap(bundle: WeatherBundle, place: Place, lang: Lang, unit: TempUnit, windUnit: WindUnit) {
  const now = Date.now();
  const hi = formatTemp(bundle.daily[0]?.tmax ?? bundle.current.temp, unit, lang);
  const lo = formatTemp(bundle.daily[0]?.tmin ?? bundle.current.temp, unit, lang);
  const locale = localeFor(lang);
  const timeZone = bundle.timezone;
  const format = (ms: number, options: Intl.DateTimeFormatOptions) =>
    Number.isFinite(ms) && ms > 0 ? new Intl.DateTimeFormat(locale, { timeZone, ...options }).format(ms) : "—";
  const time = (ms: number) => format(ms, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const today = dayKey(now, timeZone);
  const daily = bundle.daily.filter((day) => dayKey(day.t, timeZone) >= today);
  const solar = daily[0];
  const daylight = solar && solar.sunrise > 0 && solar.sunset > solar.sunrise
    ? Math.round((solar.sunset - solar.sunrise) / 60_000) : null;
  const detail = lang.toLowerCase().split("-")[0] === "ar";
  return {
    snapshotDateKey: today,
    lunarAt: now,
    lunarPhase: moonState(now).frac,
    lunarSouth: place.lat < 0,
    feels: formatTemp(bundle.current.feels, unit, lang),
    humidity: formatPercent(bundle.current.humidity, lang),
    humidityValue: Number.isFinite(bundle.current.humidity) ? bundle.current.humidity : null,
    windLabel: formatWind(bundle.current.wind, windUnit, lang),
    windDirection: Number.isFinite(bundle.current.dir) ? Math.round(bundle.current.dir) : null,
    pressureLabel: Number.isFinite(bundle.current.pressure) ? `${Math.round(bundle.current.pressure)} hPa` : "",
    visibilityLabel: Number.isFinite(bundle.current.visibility) ? `${(bundle.current.visibility / 1000).toFixed(1)} km` : "",
    rainValue: Number.isFinite(solar?.pop) ? solar?.pop : null,
    uvValue: Number.isFinite(solar?.uv) ? solar?.uv : null,
    isDay: bundle.current.isDay,
    hourly: bundle.hourly.filter((hour) => hour.t >= now - 3_600_000).slice(0, 18).map(hour => ({
      time: hour.t, label: time(hour.t), temp: formatTemp(hour.temp, unit, lang),
      rain: formatPercent(hour.pop, lang), icon: widgetIcon(hour.code, hour.isDay),
    })),
    dateLabel: format(now, { weekday: "long", month: "long", day: "numeric" }),
    conditionsLabel: detail
      ? `الرطوبة ${formatPercent(bundle.current.humidity, lang)} · الرياح ${formatWind(bundle.current.wind, windUnit, lang)}`
      : `Humidity ${formatPercent(bundle.current.humidity, lang)} · Wind ${formatWind(bundle.current.wind, windUnit, lang)}`,
    sunLabel: detail ? `الشروق ${time(solar?.sunrise ?? 0)} · الغروب ${time(solar?.sunset ?? 0)}`
      : `Sunrise ${time(solar?.sunrise ?? 0)} · Sunset ${time(solar?.sunset ?? 0)}`,
    extraLabel: (detail ? `الإحساس ${formatTemp(bundle.current.feels, unit, lang)}`
      : `Feels like ${formatTemp(bundle.current.feels, unit, lang)}`)
      + (daylight === null ? "" : ` · ${detail ? "مدة النهار" : "Daylight"} ${Math.floor(daylight / 60)}:${String(daylight % 60).padStart(2, "0")}`),
    forecast: daily.slice(0, 7).map((day) => ({
      weekday: format(day.t, { weekday: "long" }),
      short: format(day.t, { weekday: "narrow" }),
      abbreviated: format(day.t, { weekday: "short" }),
      date: format(day.t, { day: "numeric" }),
      today: dayKey(day.t, timeZone) === today,
      high: formatTemp(day.tmax, unit, lang),
      low: formatTemp(day.tmin, unit, lang),
      icon: widgetIcon(day.code, true),
      dateKey: dayKey(day.t, timeZone),
      rain: formatPercent(day.pop, lang),
      min: Number.isFinite(day.tmin) ? day.tmin : null,
      max: Number.isFinite(day.tmax) ? day.tmax : null,
    })),
    id: place.id,
    locationId: place.id,
    lat: place.lat,
    lon: place.lon,
    timezone: bundle.timezone,
    observedAt: bundle.current.t,
    updatedAt: bundle.fetchedAt,
    city: placeTitle(place, lang),
    temp: formatTemp(bundle.current.temp, unit, lang),
    condition: t(lang, weatherKey(bundle.current.code)),
    hilo: `↑ ${hi}   ↓ ${lo}`,
    icon: widgetIcon(bundle.current.code, bundle.current.isDay),
    days: bundle.daily.slice(0, 4).map((d) => ({
      name: formatDayLabel(d.t, bundle.timezone, lang, now),
      temp: `${formatTemp(d.tmax, unit, lang)}  ${formatTemp(d.tmin, unit, lang)}`,
      icon: widgetIcon(d.code, true),
    })),
  };
}

export const WIDGET_HERE = "@here";

export function widgetPayload(
  bundle: WeatherBundle,
  place: Place,
  places: Place[],
  lang: Lang,
  unit: TempUnit,
  rtl: boolean,
  here: { place: Place; bundle: WeatherBundle } | null,
  windUnit: WindUnit = "kmh",
) {
  const entries = readCacheFile().entries;
  const list = places.length ? places : [place];
  const cities = list.map((item) => {
    const source = item.id === place.id ? bundle : entries[item.id]?.bundle;
    if (!source) {
      return { id: item.id, city: placeTitle(item, lang), temp: "--°", condition: "", hilo: "", icon: "cloud", days: [] };
    }
    return citySnap(source, item, lang, unit, windUnit);
  });
  const hereSnap = here ? { ...citySnap(here.bundle, here.place, lang, unit, windUnit), id: WIDGET_HERE } : null;
  return { ...citySnap(bundle, place, lang, unit, windUnit), rtl, unit, locale: localeFor(lang), cities, here: hereSnap };
}

export function readWidgetTemperature(placeId: string): string | undefined {
  const bridge = (window as Window & {
    AndroidWidget?: { backgroundTemperature?: () => string; backgroundTemperatureFor?: (id: string) => string };
  }).AndroidWidget;
  return bridge?.backgroundTemperatureFor?.(placeId) ?? bridge?.backgroundTemperature?.();
}

export function subscribeWidgetTemperature(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  window.addEventListener("focus", onChange);
  return () => {
    document.removeEventListener("visibilitychange", onChange);
    window.removeEventListener("focus", onChange);
  };
}

export function sharedTemperature(bundle: WeatherBundle, place: Place, nativeReading?: string) {
  const current = { celsius: bundle.current.temp, updatedAt: bundle.fetchedAt };
  if (!nativeReading) return current;
  try {
    const reading = JSON.parse(nativeReading);
    if (reading?.locationId !== place.id || reading.lat !== place.lat || reading.lon !== place.lon ||
        !Number.isFinite(reading.celsius) || !Number.isFinite(reading.observedAt) ||
        !Number.isFinite(reading.updatedAt)) return current;
    if (reading.observedAt > bundle.current.t ||
        (reading.observedAt === bundle.current.t && reading.updatedAt > bundle.fetchedAt)) {
      return { celsius: reading.celsius as number, updatedAt: reading.updatedAt as number };
    }
  } catch { /* Older native bridge or malformed cache. */ }
  return current;
}
