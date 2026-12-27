import { dayKey } from "./calendarDayKey.ts";
import type { WeatherBundle } from "./types";

export function todayForecast(bundle: WeatherBundle, now: number) {
  const date = dayKey(now, bundle.timezone);
  const day = bundle.daily.find((row) => dayKey(row.t, bundle.timezone) === date);
  if (!date || !day) return null;

  const hours = bundle.hourly.filter((row) =>
    row.t >= now && dayKey(row.t, bundle.timezone) === date);
  const precipitation = hours.find((row) => row.precip > 0 && (
    (row.code >= 51 && row.code <= 67) || (row.code >= 71 && row.code <= 77) ||
    (row.code >= 80 && row.code <= 86) || row.code >= 95
  ));
  if (precipitation) {
    const { code, t } = precipitation;
    const kind = code >= 95 ? "storm" : (code >= 71 && code <= 77) || code === 85 || code === 86 ? "snow" : "rain";
    let previous = t;
    let end: number | undefined;
    for (const row of hours.slice(hours.indexOf(precipitation) + 1)) {
      if (row.t - previous !== 3_600_000 || !Number.isFinite(row.precip) || row.precip < 0) break;
      if (row.precip === 0) {
        end = row.t;
        break;
      }
      previous = row.t;
    }
    return end === undefined ? { kind, time: t } as const : { kind, time: t, end } as const;
  }

  const gust = hours.reduce<(typeof hours)[number] | undefined>(
    (peak, row) => Number.isFinite(row.gust) && row.gust >= 45 && (!peak || row.gust > peak.gust) ? row : peak,
    undefined,
  );
  if (gust) return { kind: "gust", speed: gust.gust, time: gust.t } as const;

  return Number.isFinite(day.tmax) && Number.isFinite(day.code)
    ? { kind: "daily", code: day.code, high: day.tmax } as const
    : null;
}
