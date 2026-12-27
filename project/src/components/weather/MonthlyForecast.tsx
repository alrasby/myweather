import { CalendarDays, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { dayKey, formatNumber, formatTemp, placeTitle } from "@/weather/format";
import { proxyFetch } from "@/weather/net";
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
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-labelledby="monthly-forecast-heading"
        className="wx-monthly-dialog wx-card fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-auto rounded-3xl border border-line p-4 text-fg backdrop:bg-black/55"
        dir={ar ? "rtl" : "ltr"}>
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="monthly-forecast-heading" className="text-lg font-bold">{ar ? "توقعات الأشهر" : "Monthly outlook"}</h2>
            <p className="text-sm">{placeTitle(place, lang)}</p>
          </div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label={ar ? "إغلاق" : "Close"}
            className="grid size-11 place-items-center rounded-full border border-line"><X size={19} /></button>
        </header>
        <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <select aria-label={ar ? "الشهر" : "Month"} value={monthIndex} onChange={e => setMonthIndex(Number(e.target.value))}
            className="min-h-11 rounded-xl border border-line bg-transparent px-2">
            {months.map((date, i) => <option key={i} value={i}>{monthLabel.format(date)}</option>)}
          </select>
          <select aria-label={ar ? "البيانات" : "Metric"} value={mode} onChange={e => setMode(e.target.value === "rain" ? "rain" : "temp")}
            className="min-h-11 rounded-xl border border-line bg-transparent px-2">
            <option value="temp">{ar ? "الحرارة" : "Temperature"}</option>
            <option value="rain">{ar ? "الأمطار" : "Rain"}</option>
          </select>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={`weekday-${i}`} className="truncate py-1">{weekdays.format(Date.UTC(2024, 0, 7 + i))}</span>
          ))}
          {Array.from({ length: first.getUTCDay() }, (_, i) => <span key={`blank-${i}`} aria-hidden="true" />)}
          {Array.from({ length: days }, (_, i) => {
            const date = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), i + 1)).toISOString().slice(0, 10);
            const near = date >= today ? daily.get(date) : undefined;
            const reading = near ?? (date >= today ? seasonal?.get(date) : undefined);
            return (
              <div key={date} aria-current={date === today ? "date" : undefined}
                className={`flex min-h-14 min-w-0 flex-col items-center justify-start rounded-lg border py-1 tabular-nums ${date === today ?
                  "border-current" : near ? "border-line bg-current/10" : "border-transparent"}`}>
                <span className="mb-1 font-medium">{formatNumber(i + 1, lang)}</span>
                {reading && (mode === "temp" ? <>
                  <span className="font-bold">{temp(reading.high)}</span>
                  <span className="opacity-75">{temp(reading.low)}</span>
                </> : <span className="font-bold">{reading.rain !== null && Number.isFinite(reading.rain)
                  ? formatNumber(reading.rain, lang, 1) : "—"}</span>)}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs leading-relaxed">
          {ar ? "الخلايا المظللة تعرض التوقعات القريبة. بقية القيم تقديرات موسمية من Open‑Meteo للأشهر الثلاثة المقبلة، وقد تتغير. الأمطار بالملّيمتر."
            : "Shaded days show the short-range forecast. Other values are seasonal estimates from Open‑Meteo for the next three months and may change. Rain is in millimetres."}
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
