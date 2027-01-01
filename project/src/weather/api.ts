import { reconcileSkyCode } from "@/weather/skyCondition";
import { daylightNow, solarDaylight } from "@/weather/astro";
import { estimateBundle } from "@/weather/estimate";
import { repairSolarForecast, solarEventsForDate } from "@/weather/solarForecast";
import { metRainRate, isRecentObservation, validDailyTemperatures } from "@/weather/forecastQuality";
import { dayKey } from "@/weather/format";
import { isQuotaBlocked, markQuota } from "@/weather/grid";
import { proxyFetch } from "@/weather/net";
import { parseMarineSnapshot } from "@/weather/marineTides";
import { coastalDistanceKm } from "@/weather/coastline";
import { normalizePlaceQuery, searchLocal } from "@/weather/places-index";
import { cityKey, mergeCityResults, relaxedCityQuery } from "@/weather/placeSearchQuality";
import { queryLanguage } from "@/weather/searchScript";
import { photonCities } from "@/weather/photonCity";
import { configuredPrivateGeocoder, privateGeocoderUrl } from "@/weather/privateGeocoder";
import { parseCoordinatePlace } from "@/weather/coordinateSearch";
import { CACHE_KEY, CACHE_TTL_MS, MAX_CACHED_PLACES, type Place, type WeatherBundle } from "@/weather/types";

type CacheEntry = { at: number; bundle: WeatherBundle };

export type CacheFile = {
  places: Place[];
  activeId: string;
  entries: Record<string, CacheEntry>;
};

const inflight = new Map<string, Promise<{ bundle: WeatherBundle; stale: boolean; estimated: boolean }>>();

function emptyCache(): CacheFile {
  return { places: [], activeId: "", entries: {} };
}

export function readCacheFile(): CacheFile {
  if (typeof localStorage === "undefined") return emptyCache();
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return emptyCache();
    const parsed = JSON.parse(raw) as Partial<CacheFile>;
    const places = Array.isArray(parsed.places) ? parsed.places.slice(0, MAX_CACHED_PLACES) : [];
    const entries = parsed.entries && typeof parsed.entries === "object" ? parsed.entries : {};
    // Repair legacy MET.no solar times in place without invalidating the
    // cache key, saved cities, settings, or other weather values on upgrades.
    const corrected: Record<string, CacheEntry> = {};
    for (const [id, entry] of Object.entries(entries)) {
      if (!entry?.bundle || !Number.isFinite(entry.at)) continue;
      const place = places.find((item) => item.id === id);
      const bundle = place ? repairSolarForecast(entry.bundle, place) : entry.bundle;
      const code = reconcileSkyCode(bundle.current.code, bundle.current.cloud);
      corrected[id] = code === bundle.current.code ? { ...entry, bundle }
        : { ...entry, bundle: { ...bundle, current: { ...bundle.current, code } } };
    }
    return {
      places,
      activeId: typeof parsed.activeId === "string" ? parsed.activeId : "",
      entries: corrected,
    };
  } catch {
    return emptyCache();
  }
}

export function writeCacheFile(file: CacheFile) {
  if (typeof localStorage === "undefined") return;
  try {
    const ids = new Set(file.places.map((place) => place.id));
    const entries: Record<string, CacheEntry> = {};
    const kept = Object.entries(file.entries)
      .filter(([id]) => ids.has(id))
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, MAX_CACHED_PLACES);
    for (const [id, entry] of kept) entries[id] = entry;
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        places: file.places.slice(0, MAX_CACHED_PLACES),
        activeId: file.activeId,
        entries,
      }),
    );
  } catch {
    /* التخزين ممتلئ */
  }
}

export function clearBundles() {
  const file = readCacheFile();
  file.entries = {};
  writeCacheFile(file);
}

const forecastListeners = new Set<(bundle: WeatherBundle) => void>();

export function onForecastUpdated(listener: (bundle: WeatherBundle) => void) {
  forecastListeners.add(listener);
  return () => { forecastListeners.delete(listener); };
}

function rememberBundle(id: string, bundle: WeatherBundle) {
  const file = readCacheFile();
  file.entries[id] = { at: Date.now(), bundle };
  writeCacheFile(file);
  for (const listener of forecastListeners) listener(bundle);
}

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function finite(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : NaN;
}

/** وقت Open-Meteo: إن كان بلا منطقة نطرح إزاحة المنطقة بعد قراءته كأنه UTC. */
function parseWall(value: string | undefined, offsetSec: number): number {
  if (!value) return NaN;
  if (value.endsWith("Z") || /[+-]\d\d:\d\d$/.test(value)) return Date.parse(value);
  const utc = Date.parse(`${value}Z`);
  return Number.isFinite(utc) ? utc - offsetSec * 1000 : NaN;
}

function buildBundle(
  place: Place,
  json: Record<string, unknown>,
  air: WeatherBundle["air"],
  marine: WeatherBundle["marine"],
): WeatherBundle {
  const offset = num(json.utc_offset_seconds, 0);
  const timezone = typeof json.timezone === "string" && json.timezone ? json.timezone : "UTC";
  const hourly = (json.hourly ?? {}) as Record<string, unknown>;
  const times = Array.isArray(hourly.time) ? (hourly.time as string[]) : [];
  const hourRows = times.map((stamp, i) => ({
    t: parseWall(stamp, offset),
    temp: finite((hourly.temperature_2m as number[] | undefined)?.[i]),
    precip: finite((hourly.precipitation as number[] | undefined)?.[i]),
    pop: finite((hourly.precipitation_probability as number[] | undefined)?.[i]),
    code: reconcileSkyCode(num((hourly.weather_code as number[] | undefined)?.[i]), (hourly.cloud_cover as number[] | undefined)?.[i]),
    wind: num((hourly.wind_speed_10m as number[] | undefined)?.[i]),
    gust: num((hourly.wind_gusts_10m as number[] | undefined)?.[i]),
    feels: num((hourly.apparent_temperature as number[] | undefined)?.[i]),
    uv: num((hourly.uv_index as number[] | undefined)?.[i]),
    isDay: num((hourly.is_day as number[] | undefined)?.[i]) === 1,
    pressure: num((hourly.pressure_msl as number[] | undefined)?.[i]),
  }));
  const daily = (json.daily ?? {}) as Record<string, unknown>;
  const dayTimes = Array.isArray(daily.time) ? (daily.time as string[]) : [];
  const dayRows = dayTimes.map((stamp, i) => ({
    t: parseWall(`${stamp}T12:00`, offset),
    code: num((daily.weather_code as number[] | undefined)?.[i]),
    tmax: finite((daily.temperature_2m_max as number[] | undefined)?.[i]),
    tmin: finite((daily.temperature_2m_min as number[] | undefined)?.[i]),
    sunrise: parseWall(String((daily.sunrise as string[] | undefined)?.[i] ?? ""), offset),
    sunset: parseWall(String((daily.sunset as string[] | undefined)?.[i] ?? ""), offset),
    precip: finite((daily.precipitation_sum as number[] | undefined)?.[i]),
    pop: finite((daily.precipitation_probability_max as number[] | undefined)?.[i]),
    uv: num((daily.uv_index_max as number[] | undefined)?.[i]),
    wind: num((daily.wind_speed_10m_max as number[] | undefined)?.[i]),
  }));
  const current = (json.current ?? {}) as Record<string, unknown>;
  const bundle: WeatherBundle = {
    placeId: place.id,
    timezone,
    offset,
    fetchedAt: Date.now(),
    current: {
      t: parseWall(String(current.time ?? ""), offset) || Date.now(),
      temp: finite(current.temperature_2m),
      feels: finite(current.apparent_temperature),
      humidity: num(current.relative_humidity_2m),
      precip: finite(current.precipitation),
      code: reconcileSkyCode(num(current.weather_code), current.cloud_cover),
      cloud: num(current.cloud_cover),
      pressure: num(current.pressure_msl),
      wind: num(current.wind_speed_10m),
      gust: num(current.wind_gusts_10m),
      dir: num(current.wind_direction_10m),
      visibility: num(current.visibility, 10_000),
      isDay: num(current.is_day) === 1,
    },
    hourly: hourRows.filter((row) => Number.isFinite(row.t)),
    daily: dayRows.filter((row) => Number.isFinite(row.t) && validDailyTemperatures(row.tmax, row.tmin)),
    air,
    marine,
    marineVersion: 3,
  };
  if (!Number.isFinite(bundle.current.temp)) {
    const now = Date.now();
    let nearest: (typeof bundle.hourly)[number] | null = null;
    let best = Infinity;
    for (const row of bundle.hourly) {
      if (!Number.isFinite(row.temp)) continue;
      const dist = Math.abs(row.t - now);
      if (dist < best) {
        nearest = row;
        best = dist;
      }
    }
    if (nearest && best < 3 * 3_600_000) {
      bundle.current.temp = nearest.temp;
      if (!Number.isFinite(bundle.current.feels)) bundle.current.feels = nearest.feels;
      if (!Number.isFinite(bundle.current.precip)) bundle.current.precip = nearest.precip;
    }
  }
  // Preserve Open-Meteo daily precipitation_sum and probability_max.
  // Replacing daily totals using >=18 hourly samples can silently turn a
  // partial-day sum into a false full-day forecast.
  if (!Number.isFinite(bundle.current.feels)) bundle.current.feels = bundle.current.temp;
  if (!Number.isFinite(bundle.current.precip)) bundle.current.precip = 0;
  bundle.current.isDay = daylightNow(Date.now(), place.lat, place.lon, bundle.daily, bundle.hourly);
  return bundle;
}

async function fetchAir(place: Place, signal?: AbortSignal): Promise<WeatherBundle["air"]> {
  const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  url.searchParams.set("latitude", String(place.lat));
  url.searchParams.set("longitude", String(place.lon));
  url.searchParams.set("current", "us_aqi,pm2_5,pm10,dust");
  url.searchParams.set("hourly", "dust");
  url.searchParams.set("forecast_hours", "48");
  url.searchParams.set("timezone", "auto");
  const res = await proxyFetch(url.toString(), signal);
  if (!res.ok) return null;
  const json = (await res.json()) as {
    utc_offset_seconds?: number;
    current?: { us_aqi?: number | null; pm2_5?: number | null; pm10?: number | null; dust?: number | null };
    hourly?: { time?: string[]; dust?: number[] };
  };
  const offset = json.utc_offset_seconds ?? 0;
  const dustHourly = (json.hourly?.time ?? []).slice(0, 48).map((stamp, i) => ({
    t: parseWall(stamp, offset),
    v: num(json.hourly?.dust?.[i]),
  }));
  const cur = json.current ?? {};
  const orNull = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  return {
    aqi: orNull(cur.us_aqi),
    pm25: orNull(cur.pm2_5),
    pm10: orNull(cur.pm10),
    dust: orNull(cur.dust),
    dustHourly,
  };
}

async function fetchMarine(place: Place, signal?: AbortSignal): Promise<WeatherBundle["marine"]> {
  const url = new URL("https://marine-api.open-meteo.com/v1/marine");
  url.searchParams.set("latitude", String(place.lat));
  url.searchParams.set("longitude", String(place.lon));
  // One real marine request supplies both the wave and the sea-level curve.
  url.searchParams.set("current", "wave_height");
  url.searchParams.set("hourly", "sea_level_height_msl");
  url.searchParams.set("forecast_days", "3");
  url.searchParams.set("past_days", "1");
  url.searchParams.set("timeformat", "unixtime");
  url.searchParams.set("timezone", "UTC");
  url.searchParams.set("cell_selection", "sea");
  const res = await proxyFetch(url.toString(), signal);
  if (!res.ok) return null;
  const [raw,shoreKm]=await Promise.all([res.json(),coastalDistanceKm(place.lat,place.lon)]);
  return parseMarineSnapshot(raw,place.lat,place.lon,Date.now(),shoreKm);
}

async function fetchOpenMeteo(place: Place, signal?: AbortSignal, onCore?: (bundle: WeatherBundle) => void): Promise<WeatherBundle> {
  if (isQuotaBlocked()) throw new Error("quota");
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(place.lat));
  url.searchParams.set("longitude", String(place.lon));
  url.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility",
  );
  url.searchParams.set(
    "hourly",
    "temperature_2m,precipitation,precipitation_probability,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,apparent_temperature,uv_index,is_day,pressure_msl",
  );
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,uv_index_max,wind_speed_10m_max",
  );
  url.searchParams.set("forecast_days", "15");
  // Best-match combines the finest available regional and global models;
  // fixed ECMWF-only forecasts would lower local accuracy in many regions.
  url.searchParams.set("models", "best_match");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("wind_speed_unit", "kmh");
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("precipitation_unit", "mm");
  url.searchParams.set("cell_selection", "land");
  const forecastRequest = proxyFetch(url.toString(), signal);
  // Air quality and coastal observations are independent. Starting them in
  // parallel saves the previously serialized two extra network round trips.
  const supplements = Promise.all([
    fetchAir(place, signal).catch(() => null),
    fetchMarine(place, signal).catch(() => null),
  ]);
  const res = await forecastRequest;
  if (res.status === 429) {
    const body = await res.text().catch(() => "");
    if (/daily (api )?request limit|daily limit exceeded/i.test(body)) markQuota(30 * 60_000);
    throw new Error("quota");
  }
  if (!res.ok) throw new Error(`http ${res.status}`);
  const json = (await res.json()) as Record<string, unknown>;
  if (json.error) {
    const reason = String((json as { reason?: unknown }).reason ?? "");
    if (/daily (api )?request limit|daily limit exceeded/i.test(reason)) markQuota(30 * 60_000);
    throw new Error(reason || "forecast");
  }
  const bundle = buildBundle(place, json, null, null);
  if (!Number.isFinite(bundle.current.temp) || bundle.hourly.length < 6 ||
      bundle.daily.length < 3 || !isRecentObservation(bundle.current.t, Date.now())) {
    throw new Error("incomplete-or-stale-open-meteo-forecast");
  }
  bundle.forecastSource = "open-meteo-best-match";
  signal?.throwIfAborted();
  onCore?.(bundle);
  const [air, marine] = await supplements;
  return { ...bundle, air, marine };
}

const MET_UA = "MyWeather/1.0 (https://nabdhserv.net; net.nabdhserv.myweather)";

type MetDetails = {
  air_pressure_at_sea_level?: number;
  air_temperature?: number;
  cloud_area_fraction?: number;
  relative_humidity?: number;
  wind_from_direction?: number;
  wind_speed?: number;
  precipitation_amount?: number;
};

type MetData = {
  instant?: { details?: MetDetails };
  next_1_hours?: { summary?: { symbol_code?: string }; details?: MetDetails };
  next_6_hours?: { summary?: { symbol_code?: string }; details?: MetDetails };
  next_12_hours?: { summary?: { symbol_code?: string }; details?: MetDetails };
};

function zoneFromLon(lon: number): { timezone: string; offset: number } {
  const offsetHours = Math.max(-12, Math.min(14, Math.round(lon / 15)));
  const offset = offsetHours * 3600;
  const timezone = offsetHours === 0 ? "UTC" : `Etc/GMT${offsetHours > 0 ? "-" : "+"}${Math.abs(offsetHours)}`;
  return { timezone, offset };
}

function wmoFromSymbol(symbol: string): number {
  const s = symbol.toLowerCase().replace(/_(day|night|polartwilight)$/g, "");
  const table: Record<string, number> = {
    clearsky: 0,
    fair: 1,
    partlycloudy: 2,
    cloudy: 3,
    fog: 45,
    lightrainshowers: 80,
    rainshowers: 81,
    heavyrainshowers: 82,
    lightrain: 61,
    rain: 63,
    heavyrain: 65,
    lightsleetshowers: 56,
    sleetshowers: 67,
    heavysleetshowers: 68,
    lightsleet: 56,
    sleet: 67,
    heavysleet: 68,
    lightsnow: 71,
    snow: 73,
    heavysnow: 75,
    lightsnowshowers: 85,
    snowshowers: 86,
    heavysnowshowers: 86,
    lightrainshowersandthunder: 95,
    rainshowersandthunder: 95,
    heavyrainshowersandthunder: 99,
    lightrainandthunder: 95,
    rainandthunder: 95,
    heavyrainandthunder: 99,
    lightsnowandthunder: 95,
    snowandthunder: 95,
  };
  if (s in table) return table[s]!;
  if (s.includes("thunder")) return 95;
  if (s.includes("snow")) return 73;
  if (s.includes("sleet")) return 67;
  if (s.includes("rain")) return 63;
  if (s.includes("fog")) return 45;
  if (s.includes("cloud")) return 3;
  return 2;
}

function metSymbol(data: MetData): string {
  return data.next_1_hours?.summary?.symbol_code || data.next_6_hours?.summary?.symbol_code || data.next_12_hours?.summary?.symbol_code || "";
}

function metPeriodMm(data: MetData, stepH: number): number {
  const one = data.next_1_hours?.details?.precipitation_amount;
  const six = data.next_6_hours?.details?.precipitation_amount;
  const twelve = data.next_12_hours?.details?.precipitation_amount;
  // Long-window amounts are not per-hour values. Normalize before integrating
  // irregular MET.no time steps, or daily totals can be grossly exaggerated.
  return metRainRate(one, six, twelve) * Math.max(1, stepH);
}

function feelsLike(temp: number, rh: number, windKmh: number): number {
  if (temp >= 27 && rh >= 40) {
    const hi =
      -8.7847 +
      1.6114 * temp +
      2.3385 * rh -
      0.1461 * temp * rh -
      0.0123 * temp * temp -
      0.0164 * rh * rh +
      0.0022 * temp * temp * rh +
      0.0007 * temp * rh * rh -
      0.00000358 * temp * temp * rh * rh;
    if (Number.isFinite(hi)) return Math.round(hi * 10) / 10;
  }
  return Math.round(temp * 10) / 10;
}

function clearUv(lat: number, ms: number): number {
  const start = Date.UTC(new Date(ms).getUTCFullYear(), 0, 0);
  const doy = Math.floor((ms - start) / 86_400_000);
  const decl = 23.44 * Math.cos((2 * Math.PI * (doy - 172)) / 365);
  return Math.max(0, Math.round(10 * Math.cos(((lat - decl) * Math.PI) / 180)));
}

/** مصدر ثانٍ عندما يرفض Open-Meteo الطلب أو ينقطع. الأرقام حقيقية وليست تقديرًا مناخيًا. */
async function fetchMet(place: Place, signal?: AbortSignal): Promise<WeatherBundle> {
  const url = new URL("https://api.met.no/weatherapi/locationforecast/2.0/compact");
  url.searchParams.set("lat", place.lat.toFixed(4));
  url.searchParams.set("lon", place.lon.toFixed(4));
  const res = await proxyFetch(url.toString(), signal, { "User-Agent": MET_UA });
  if (!res.ok) throw new Error(`http ${res.status}`);
  const json = (await res.json()) as { properties?: { timeseries?: { time: string; data?: MetData }[] } };
  const series = json.properties?.timeseries ?? [];
  if (!series.length) throw new Error("met-empty");
  const { timezone, offset } = zoneFromLon(place.lon);
  const times = series.map((row) => Date.parse(row.time));
  const slots = series.flatMap((row, i) => {
    const t = times[i] ?? NaN;
    if (!Number.isFinite(t)) return [];
    const details = row.data?.instant?.details ?? {};
    const temp = num(details.air_temperature);
    const rh = num(details.relative_humidity);
    const wind = num(details.wind_speed) * 3.6;
    const next = times[i + 1];
    const stepH = Number.isFinite(next) ? Math.max(1, Math.round(((next as number) - t) / 3_600_000)) : 1;
    const period = metPeriodMm(row.data ?? {}, stepH);
    const precip = period / stepH;
    return [
      {
        period,
        hour: {
          t,
          temp,
          precip,
          pop: precip >= 0.3 ? 70 : precip > 0 ? 35 : 0,
          code: reconcileSkyCode(wmoFromSymbol(metSymbol(row.data ?? {})), details.cloud_area_fraction),
          wind,
          gust: wind * 1.35,
          feels: feelsLike(temp, rh, wind),
          uv: solarDaylight(place.lat, place.lon, t) ? clearUv(place.lat, t) : 0,
          isDay: solarDaylight(place.lat, place.lon, t),
          pressure: num(details.air_pressure_at_sea_level),
        },
      },
    ];
  });
  if (!slots.length) throw new Error("met-empty");
  const hourly = slots.map((slot) => slot.hour);
  const byDay = new Map<string, typeof slots>();
  for (const slot of slots) {
    const key = dayKey(slot.hour.t, timezone);
    const list = byDay.get(key);
    if (list) list.push(slot);
    else byDay.set(key, [slot]);
  }
  const daily = [...byDay.entries()].map(([key, rows]) => {
    const noon = Date.parse(`${key}T12:00:00Z`) - offset * 1000;
    const temps = rows.map((row) => row.hour.temp);
    const precip = rows.reduce((sum, row) => sum + row.period, 0);
    const mid = rows.reduce((best, row) => (Math.abs(row.hour.t - noon) < Math.abs(best.hour.t - noon) ? row : best));
    // sunArc's argument is UTC noon of the city's calendar DATE.
    // 'noon' above is already timezone-adjusted local noon. Passing it to
    // sunArc shifted sunrise/sunset by the UTC offset a second time.
    const sun = solarEventsForDate(key, place.lat, place.lon);
    return {
      t: noon,
      code: mid.hour.code,
      tmax: Math.max(...temps),
      tmin: Math.min(...temps),
      sunrise: sun.rise,
      sunset: sun.set,
      precip: Math.round(precip * 10) / 10,
      pop: Math.max(...rows.map((row) => row.hour.pop)),
      uv: clearUv(place.lat, noon),
      wind: Math.max(...rows.map((row) => row.hour.wind)),
    };
  });
  const now = Date.now();
  const nearest = hourly.reduce((best, row) => (Math.abs(row.t - now) < Math.abs(best.t - now) ? row : best));
  const instant = series.find((row) => Date.parse(row.time) === nearest.t)?.data?.instant?.details ?? {};
  const cloud = instant.cloud_area_fraction;
  // A MET shower symbol summarizes a forecast interval. Use the cloud
  // fraction from the matching instant for the current sky description.
  const forecastShowers = nearest.code >= 80 && nearest.code <= 82;
  const currentCode = forecastShowers && typeof cloud === "number" && Number.isFinite(cloud)
    ? cloud < 10 ? 0 : cloud < 35 ? 1 : cloud < 85 ? 2 : 3
    : nearest.code;
  return {
    forecastSource: "met-no",
    placeId: place.id,
    timezone,
    offset,
    fetchedAt: now,
    current: {
      t: nearest.t,
      temp: nearest.temp,
      feels: nearest.feels,
      humidity: Math.round(num(instant.relative_humidity)),
      precip: nearest.precip,
      code: reconcileSkyCode(currentCode, cloud),
      cloud: num(cloud),
      pressure: num(instant.air_pressure_at_sea_level),
      wind: nearest.wind,
      gust: nearest.gust,
      dir: num(instant.wind_from_direction),
      visibility: 10_000,
      isDay: daylightNow(now, place.lat, place.lon, daily, hourly),
    },
    hourly,
    daily,
    air: null,
    marine: null,
    marineVersion: 3,
  };
}

async function fetchForecast(place: Place, signal?: AbortSignal, onCore?: (bundle: WeatherBundle) => void): Promise<WeatherBundle> {
  let primary: unknown;
  if (!isQuotaBlocked()) {
    try {
      return await fetchOpenMeteo(place, signal, onCore);
    } catch (err) {
      if (aborted(err, signal)) throw err;
      primary = err;
    }
  }
  try {
    // Marine availability is independent of the weather provider: if the
    // primary forecast fails, do not silently lose tide eligibility/data.
    const [bundle, marine] = await Promise.all([
      fetchMet(place, signal),
      fetchMarine(place, signal).catch(() => null),
    ]);
    return { ...bundle, marine };
  } catch (err) {
    if (aborted(err, signal)) throw err;
    throw primary instanceof Error ? primary : err;
  }
}

function aborted(err: unknown, signal?: AbortSignal): boolean {
  return !!signal?.aborted || (err instanceof DOMException && err.name === "AbortError");
}

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException("aborted", "AbortError"));
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function loadWeather(
  place: Place,
  opts?: { force?: boolean; signal?: AbortSignal; onCore?: (bundle: WeatherBundle) => void },
): Promise<{ bundle: WeatherBundle; stale: boolean; estimated: boolean }> {
  const key = `${place.id}|${opts?.force ? "f" : "c"}`;
  // طلب مربوط بإشارة إلغاء لا يُشارَك: تبديل المدينة يلغي الأول، والثاني يجب أن يبدأ من جديد.
  if (!opts?.signal && !opts?.onCore) {
    const existing = inflight.get(key);
    if (existing) return existing;
  }
  const job = (async () => {
    const cached = readCacheFile().entries[place.id];
    const fresh = !!cached && cached.bundle.marineVersion === 3 &&
      Date.now() - cached.at < CACHE_TTL_MS;
    if (cached && fresh && !opts?.force) return { bundle: cached.bundle, stale: false, estimated: false };
    let last: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (opts?.signal?.aborted) throw new DOMException("aborted", "AbortError");
      try {
        const bundle = await fetchForecast(place, opts?.signal, opts?.onCore);
        // Preserve known coastal eligibility if the secondary forecast provider
        // does not include marine data or the separate marine API is offline.
        if (bundle.marine == null && cached?.bundle.marineVersion === 3 && cached.bundle.marine?.coastal) {
          // A brief Marine outage must not reclassify a known coastal city as
          // inland. Reuse only still-relevant ACTUAL sea-level samples.
          const oldTide = cached.bundle.marine.tide;
          bundle.marine = { coastal: true, wave: null,
            tide: oldTide && Date.now() - oldTide.fetchedAt < 6 * 3600000 ? oldTide : null };
        }
        opts?.signal?.throwIfAborted();
        rememberBundle(place.id, bundle);
        return { bundle, stale: false, estimated: false };
      } catch (err) {
        if (aborted(err, opts?.signal)) throw err;
        last = err;
        if (attempt < 2) {
          try {
            await pause(500 * (attempt + 1), opts?.signal);
          } catch (waitErr) {
            if (aborted(waitErr, opts?.signal)) throw waitErr;
          }
        }
      }
    }
    if (cached) return { bundle: cached.bundle, stale: true, estimated: false };
    if (last instanceof Error && last.message === "quota") return { bundle: estimateBundle(place), stale: true, estimated: true };
    return { bundle: estimateBundle(place), stale: true, estimated: true };
  })();
  if (!opts?.signal && !opts?.onCore) {
    inflight.set(key, job);
    void job.finally(() => {
      if (inflight.get(key) === job) inflight.delete(key);
    });
  }
  return job;
}

async function geocode(name: string, language: string, signal?: AbortSignal): Promise<Place[]> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", name);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", language);
  const res = await proxyFetch(url.toString(), signal);
  if (!res.ok) return [];
  const text = (await res.text()).trim();
  if (!text || text.startsWith("<") || text.startsWith("<!")) return [];
  let json = JSON.parse(text) as { results?: Array<Record<string, unknown>> } | string;
  if (typeof json === "string") {
    try {
      json = JSON.parse(json) as { results?: Array<Record<string, unknown>> };
    } catch {
      return [];
    }
  }
  if (!json || typeof json !== "object" || !Array.isArray(json.results)) return [];
  return json.results.filter((row) => {
    const lat = Number(row.latitude), lon = Number(row.longitude);
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat)<=90 && Math.abs(lon)<=180 && typeof row.name==="string" && row.name.trim().length>0;
  }).map((row) => {
    const lat = Number(row.latitude);
    const lon = Number(row.longitude);
    return {
      id: `${lat.toFixed(2)},${lon.toFixed(2)}`,
      name: String(row.name ?? ""),
      nameEn: language === "en" ? String(row.name ?? "") : undefined,
      country: String(row.country ?? row.country_code ?? ""),
      countryEn: language === "en" ? String(row.country ?? "") : undefined,
      admin: String(row.admin1 ?? ""),
      lat,
      lon,
      primary: false,
    };
  });
}

// Small bounded in-memory cache: returning to an exact query is immediate.
const citySearchCache = new Map<string,{ expires:number; rows:Place[] }>();
const CITY_CACHE_TTL=3*60_000;
function cacheCities(key:string,rows:Place[]):void {
 citySearchCache.delete(key);
 citySearchCache.set(key,{expires:Date.now()+CITY_CACHE_TTL,rows});
 if(citySearchCache.size>36)citySearchCache.delete(citySearchCache.keys().next().value!);
}

/** Local matches are shown immediately by CitiesScreen. Each genuine remote
 * reply progressively updates that view without waiting for slower providers;
 * all updates are guarded by the active AbortSignal. */
// Configured private/contracted geocoder. The public Photon DEMO is NEVER
// called by shipping builds; six fallback lookups/min/device prevent abuse.
const photonIssued:number[]=[];
let photonNextAt=0;
async function requestPhoton(query:string,language:string,signal:AbortSignal|undefined,
 publish:(places:Place[])=>void):Promise<void>{
 const now=Date.now();
 while(photonIssued.length&&now-photonIssued[0]!>60_000)photonIssued.shift();
 if(!configuredPrivateGeocoder||photonIssued.length>=20||signal?.aborted)return;
 const delay=Math.max(0,photonNextAt-now);
 if(delay>0){
  await new Promise<void>((resolve)=>{
   const onAbort=()=>{clearTimeout(timer);resolve();};
   const timer=setTimeout(()=>{signal?.removeEventListener("abort",onAbort);resolve();},delay);
   signal?.addEventListener("abort",onAbort,{once:true});
   if(signal?.aborted)onAbort();
  });
 }
 if(signal?.aborted)return;
 const at=Date.now();
 while(photonIssued.length&&at-photonIssued[0]!>60_000)photonIssued.shift();
 if(photonIssued.length>=20||at<photonNextAt)return;
 photonIssued.push(at);
 photonNextAt=at+350;
 try{
  const url=privateGeocoderUrl(configuredPrivateGeocoder!,query,language);
  // CapacitorHttp supports native HTTPS without browser CORS; for the web
  // deploy the trusted endpoint with CORS limited to the application origin.
  const res=await proxyFetch(url,signal);
  if(!res.ok||signal?.aborted)return;
  publish(photonCities(await res.json()));
 }catch{
  // Demo throttling/offline errors must not erase other geocoder results.
 }
}

export async function searchPlaces(
 query:string,lang:string,signal?:AbortSignal,onUpdate?:(rows:Place[])=>void,
):Promise<Place[]> {
 const trimmed=query.trim();
 if(Array.from(trimmed).length<2)return [];
 const coordinate=parseCoordinatePlace(trimmed);
 if(coordinate)return [coordinate];
 const local=searchLocal(trimmed);
 // The hosted geocoder deliberately matches 2 letters as complete names only;
 // an instant local prefix list is more useful and saves an unnecessary call.
 if(Array.from(trimmed).length===2&&local.length>0)return local;
 const key=normalizePlaceQuery(trimmed).toLowerCase()+"|"+lang;
 const cached=citySearchCache.get(key);
 if(cached&&cached.expires>Date.now())return cached.rows;
 const incoming:Place[]=[];
 const arabic=/[\u0600-\u06ff]/.test(trimmed);
 const first=queryLanguage(trimmed,lang);
 const hanOnly=/\p{Script=Han}/u.test(trimmed) &&
   !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(trimmed);
 const alternate=hanOnly?(first==="ja"?"zh":"ja"):first==="en"?"ar":"en";
 // Arabic search terms are not reliably indexed by their romanization at
 // GeoNames/Open-Meteo. Reuse the trusted bundled city's English alias where
 // its actual Arabic name matches, without guessing a false transliteration.
 const exactAlias=arabic?local.find(p=>p.nameEn&&
   cityKey(p.name).startsWith(cityKey(trimmed)))?.nameEn:null;
 const publish=(rows:Place[])=>{
  if(signal?.aborted)return;
  incoming.push(...rows);
  if(rows.length)onUpdate?.(mergeCityResults(trimmed,local,incoming));
 };
 const request=async (name:string,language:string)=>{
  try{publish(await geocode(name,language,signal));}
  catch(e){if(signal?.aborted || (e instanceof Error&&e.name==="AbortError"))return;}
 };
 // At most two parallel requests; the fast local result is already visible.
 // One uses the actual typed query; the second resolves the known bilingual
 // alias when possible, not an invented Arabic-to-Latin spelling.
 // Open-Meteo handles two letters as full names only. The private GeoNames
 // index handles real Unicode prefixes, including 東京 and Arabic pairs.
 if(Array.from(trimmed).length===2) {
   if(configuredPrivateGeocoder)await requestPhoton(trimmed,first,signal,publish);
   return mergeCityResults(trimmed,local,incoming);
 }
 const requests=[
   request(trimmed,first),
   ...(exactAlias||alternate!==first
     ? [request(exactAlias??trimmed,exactAlias?"en":alternate)] : []),
 ];
 // GeoNames indexing misses some native-script names. Search the bounded
 // OSM city-only fallback only for non-Latin names outside the local index.
 if(configuredPrivateGeocoder&&local.length===0&&
    Array.from(trimmed).length>=3)
   requests.push(requestPhoton(trimmed,first,signal,publish));
 await Promise.all(requests);
 if(signal?.aborted)return local;
 // The canonical form repairs Arabic hamza/diacritic mismatches.
 const canonical=normalizePlaceQuery(trimmed);
 if(!incoming.length&&canonical!==trimmed){
  await request(canonical,first);
 }
 // A full name that fails by its final character can still return its true
 // location via Open-Meteo's prefix index; never expand a 2-letter query.
 if(!incoming.length){
  const relaxed=relaxedCityQuery(trimmed);
  if(relaxed&&relaxed!==trimmed&&relaxed!==canonical)await request(relaxed,first);
 }
 const result=mergeCityResults(trimmed,local,incoming);
 // Do not cache failed remote lookups as negatives: weak connectivity must
 // not make a valid full-name query look empty for three further minutes.
 if(!signal?.aborted&&incoming.length>0)cacheCities(key,result);
 return result;
}

export function placeFromCoords(lat: number, lon: number, name: string, country = "", admin = ""): Place {
  return {
    id: `${lat.toFixed(3)},${lon.toFixed(3)}`,
    name,
    country,
    admin,
    lat,
    lon,
    primary: false,
  };
}
