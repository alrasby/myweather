import assert from "node:assert/strict";
import { test } from "node:test";
import { archivedDailyHigh, previousYearDate } from "./temperatureAnniversary.ts";

test("uses the same calendar day and skips a date without a prior-year match", () => {
  assert.equal(previousYearDate("2026-01-01"), "2025-01-01");
  assert.equal(previousYearDate("2024-02-29"), null);
  assert.equal(previousYearDate("2026-04-31"), null);
});

test("uses the matching daily high and rejects missing or nonnumeric values", () => {
  const date = "2025-12-22";
  assert.equal(archivedDailyHigh({ daily: { time: ["2025-12-21", date], temperature_2m_max: [27, 24.8] } }, date), 24.8);
  assert.equal(archivedDailyHigh({ daily: { time: [date], temperature_2m_max: [null] } }, date), null);
  assert.equal(archivedDailyHigh({ daily: { time: ["2025-12-21"], temperature_2m_max: [27] } }, date), null);
});
