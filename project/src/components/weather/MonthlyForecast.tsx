import { CalendarDays, Check, ChevronDown, Droplets, Thermometer, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { dayKey, formatNumber, formatTemp, placeTitle } from "@/weather/format";
import { proxyFetch } from "@/weather/net";
import "./MonthlyForecast.css";
import type { Lang, Place, Prefs, WeatherBundle } from "@/weather/types";

type Reading = { high: number | null; low: number | null; rain: number | null };
type SeasonalDaily = {
  time: string[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_sum: (number | null)[];
};

export function MonthlyForecast({ place, bundle, lang, unit }: {
  place: Place; bundle: WeatherBundle; lang: Lang; unit: Prefs["temp"];
}) {
  const monthPicker = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [monthIndex, setMonthIndex] = useState(0);
  const [mode, setMode] = useState<"temp" | "rain">("temp");
  const [seasonal, setSeasonal] = useState<Map<string, Reading>>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const ar = lang === "ar";
  const today = dayKey(Date.now(), bundle.timezone);
  const [year, month] = today.split("-").map(Number) as [number, number];
  const months = Array.from({ length: 4 }, (_, i) => new Date(Date.UTC(year, month - 1 + i, 1)));
  const first = months[monthIndex]!;
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const monthLabel = new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" });
  const weekdays = new Intl.DateTimeFormat(lang, { weekday: "short", timeZone: "UTC" });
  const daily = useMemo(() => new Map(bundle.daily.map(day => [
    dayKey(day.t, bundle.timezone),
    { high: day.tmax, low: day.tmin, rain: day.precip },
  ])), [bundle]);

  useEffect(() => {
    if (!open || seasonal) return;
    const controller = new AbortController();
    const url = new URL("https://seasonal-api.open-meteo.com/v1/seasonal");
    url.search = new URLSearchParams({
      latitude: String(place.lat),
      longitude: String(place.lon),
      forecast_days: "123",
      timezone: bundle.timezone,
      models: "ecmwf_seas5",
      daily: "temperature_2m_max,temperature_2m_min,precipitation_sum",
    }).toString();
    setFailed(false);
    void (async () => {
      try {
        const response = await proxyFetch(url.toString(), controller.signal);
        if (!response.ok) throw new Error(String(response.status));
        const { daily: result }: { daily?: SeasonalDaily } = await response.json();
        if (!result || !Array.isArray(result.time) || !Array.isArray(result.temperature_2m_max) ||
            !Array.isArray(result.temperature_2m_min) || !Array.isArray(result.precipitation_sum)) {
          throw new Error("Missing seasonal forecast");
        }
        if (!controller.signal.aborted) {
          setSeasonal(new Map(result.time.map((date, i) => [date, {
            high: result.temperature_2m_max[i] ?? null,
            low: result.temperature_2m_min[i] ?? null,
            rain: result.precipitation_sum[i] ?? null,
          }])));
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    })();
    return () => controller.abort();
  }, [open, place.lat, place.lon, bundle.timezone, seasonal, attempt]);

  const temp = (value: number | null) => value !== null && Number.isFinite(value)
    ? formatTemp(value, unit, lang) : "—";
  return (
    <>
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm font-semibold text-fg"
        onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
        <CalendarDays size={17} aria-hidden="true" />
        {ar ? "توقعات الأشهر" : "Monthly outlook"}
      </button>
      <dialog ref={dialog} onClose={() => {
        setOpen(false);
        monthPicker.current?.removeAttribute("open");
      }} aria-labelledby="monthly-forecast-heading"
        className="wx-monthly-dialog fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-auto rounded-3xl border border-line p-4 text-fg backdrop:bg-black/45"
        dir={ar ? "rtl" : "ltr"}>
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="monthly-forecast-heading" className="text-lg font-bold">{ar ? "توقعات الأشهر" : "Monthly outlook"}</h2>
            <p className="wx-monthly-place text-sm">{placeTitle(place, lang)}</p>
          </div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label={ar ? "إغلاق" : "Close"}
            className="grid size-11 place-items-center rounded-full border border-line"><X size={19} /></button>
        </header>
        <div className="wx-monthly-controls">
          <details ref={monthPicker} className="wx-monthly-picker"
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}
            onKeyDown={event => {
              if (event.key !== "Escape" || !event.currentTarget.open) return;
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.open = false;
              event.currentTarget.querySelector("summary")?.focus();
            }}>
            <summary aria-label={`${ar ? "الشهر" : "Month"} · ${monthLabel.format(first)}`}>
              <CalendarDays size={16} aria-hidden="true" />
              <span>{monthLabel.format(first)}</span>
              <ChevronDown size={15} aria-hidden="true" />
            </summary>
            <div className="wx-monthly-options">
              {months.map((date, i) => (
                <button key={date.getTime()} type="button" aria-pressed={i === monthIndex}
                  onClick={() => {
                    setMonthIndex(i);
                    const picker = monthPicker.current;
                    if (picker) {
                      picker.open = false;
                      picker.querySelector("summary")?.focus();
                    }
                  }}>
                  {monthLabel.format(date)}
                  {i === monthIndex && <Check size={17} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </details>
          <div className="wx-monthly-metrics" role="group" aria-label={ar ? "البيانات" : "Metric"}>
            <button type="button" aria-pressed={mode === "temp"} onClick={() => setMode("temp")}>
              <Thermometer size={15} aria-hidden="true" />{ar ? "الحرارة" : "Temperature"}
            </button>
            <button type="button" aria-pressed={mode === "rain"} onClick={() => setMode("rain")}>
              <Droplets size={15} aria-hidden="true" />{ar ? "الأمطار" : "Rain"}
            </button>
          </div>
        </div>
        <div className="wx-monthly-grid grid grid-cols-7 gap-1 text-center">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="wx-monthly-weekday">{weekdays.format(Date.UTC(2024, 0, 7 + i))}</span>
          ))}
          {Array.from({ length: first.getUTCDay() }, (_, i) => <span key={`blank-${i}`} aria-hidden="true" />)}
          {Array.from({ length: days }, (_, i) => {
            const date = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), i + 1)).toISOString().slice(0, 10);
            const near = date >= today ? daily.get(date) : undefined;
            const reading = near ?? (date >= today ? seasonal?.get(date) : undefined);
            return (
              <div key={date} aria-current={date === today ? "date" : undefined}
                data-near={near ? "" : undefined}
                className="wx-monthly-day">
                <span className="wx-monthly-date">{formatNumber(i + 1, lang)}</span>
                {reading && <div className="wx-monthly-reading">{mode === "temp" ? <>
                  <span className="font-bold">{temp(reading.high)}</span>
                  <span className="wx-monthly-low">{temp(reading.low)}</span>
                </> : <span className="font-bold">{reading.rain !== null && Number.isFinite(reading.rain)
                  ? formatNumber(reading.rain, lang, 1) : "—"}</span>}</div>}
              </div>
            );
          })}
        </div>
        <p className="wx-monthly-note">
          <span className="wx-monthly-key">
            {ar ? "توقعات قريبة" : "Short-range forecast"}
          </span>
          {ar ? "بقية القيم تقديرات موسمية قابلة للتغيّر من Open‑Meteo. الأمطار بالملّيمتر."
            : "Other values are seasonal estimates from Open‑Meteo and may change. Rain is in millimetres."}
        </p>
        {failed ? <div role="status" className="mt-2 text-sm">
          {ar ? "تعذّر تحميل التوقع الموسمي." : "Seasonal outlook unavailable."}
          <button type="button" className="ms-2 min-h-11 underline" onClick={() => setAttempt(a => a + 1)}>
            {ar ? "إعادة المحاولة" : "Retry"}
          </button>
        </div> : open && !seasonal ? <p role="status" className="mt-2 text-sm">
          {ar ? "جارٍ تحميل التوقع الموسمي…" : "Loading seasonal outlook…"}
        </p> : null}
      </dialog>
    </>
  );
}
