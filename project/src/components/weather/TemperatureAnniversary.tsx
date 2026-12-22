import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { formatNumber, formatTemp } from "@/weather/format";
import { proxyFetch } from "@/weather/net";
import { archivedDailyHigh } from "@/weather/temperatureAnniversary";
import type { Lang, TempUnit } from "@/weather/types";

const archiveCache = new Map<string, number>();

export function TemperatureAnniversary({ latitude, longitude, timezone, date, high, unit, lang }: {
  latitude: number;
  longitude: number;
  timezone: string;
  date: string;
  high: number;
  unit: TempUnit;
  lang: Lang;
}) {
  const url = new URL("https://archive-api.open-meteo.com/v1/archive");
  url.search = new URLSearchParams({
    latitude: latitude.toFixed(4), longitude: longitude.toFixed(4), timezone,
    start_date: date, end_date: date, daily: "temperature_2m_max", temperature_unit: "celsius",
  }).toString();
  const key = url.href;
  const [loaded, setLoaded] = useState<{ key: string; high: number } | null>(null);

  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    if (archiveCache.has(key)) return;
    const request = new AbortController();
    void proxyFetch(key, request.signal).then(async response => {
      if (!response.ok) return;
      const historicalHigh = archivedDailyHigh(await response.json(), date);
      if (request.signal.aborted || historicalHigh === null) return;
      if (archiveCache.size >= 32) {
        const first = archiveCache.keys().next().value;
        if (first) archiveCache.delete(first);
      }
      archiveCache.set(key, historicalHigh);
      setLoaded({ key, high: historicalHigh });
    }).catch(() => undefined);
    return () => request.abort();
  }, [date, key]);

  const previous = loaded?.key === key ? loaded.high : archiveCache.get(key);
  if (previous === undefined || dismissedKey === key) return null;

  const delta = (high - previous) * (unit === "f" ? 1.8 : 1);
  const magnitude = Math.round(Math.abs(delta) * 10) / 10;
  const arrowText = lang === "ar"
    ? delta > 0 ? "أكثر" : "أقل"
    : delta > 0 ? "warmer" : "cooler";
  const amount = `${formatNumber(magnitude, lang, 1)}°${unit === "f" ? "F" : "C"}`;
  const summary = magnitude === 0
    ? lang === "ar" ? "درجة الحرارة اليوم مماثلة لنفس اليوم العام الماضي" : "Today’s temperature matches this day last year"
    : lang === "ar"
      ? <>درجة الحرارة اليوم {arrowText} بـ <bdi>{amount}</bdi> من نفس اليوم العام الماضي</>
      : <>Today’s temperature is <bdi>{amount}</bdi> {arrowText} than this day last year</>;

  return (
    <aside className="wx-card relative mt-3 py-3 pl-14 pr-3 text-sm text-fg">
      <button
        type="button"
        aria-label={lang === "ar" ? "إخفاء مقارنة درجات الحرارة" : "Hide temperature comparison"}
        onClick={() => setDismissedKey(key)}
        className="absolute left-1 top-1 grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-current/5 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px]"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
      <p className="font-semibold leading-relaxed">{summary}</p>
      <p className="mt-1 text-xs text-muted">
        {lang === "ar" ? "عظمى العام الماضي" : "Last year’s high"} <bdi>{formatTemp(previous, unit, lang)}</bdi>
      </p>
    </aside>
  );
}
