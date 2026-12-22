/** Preserve the same calendar day. February 29 has no prior-year match. */
export function previousYearDate(date: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.endsWith("-02-29")) return null;
  const previous = String(Number(date.slice(0, 4)) - 1).padStart(4, "0") + date.slice(4);
  const parsed = new Date(previous + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === previous
    ? previous : null;
}

export function archivedDailyHigh(data: unknown, date: string): number | null {
  const daily = (data as { daily?: { time?: unknown; temperature_2m_max?: unknown } } | null)?.daily;
  if (!Array.isArray(daily?.time) || !Array.isArray(daily.temperature_2m_max)) return null;
  const value: unknown = daily.temperature_2m_max[daily.time.indexOf(date)];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
