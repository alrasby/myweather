import assert from "node:assert/strict";
import test from "node:test";
import { todayForecast } from "./todayForecast.ts";
import type { HourPoint, WeatherBundle } from "./types";

const now = Date.parse("2026-12-22T17:00:00Z");
const currentDay = { t: Date.parse("2026-12-21T20:00:00Z"), code: 2, tmax: 28 };

function forecast(hours: Array<[string, number, number, number]>) {
  return {
    timezone: "Asia/Muscat",
    daily: [currentDay],
    hourly: hours.map(([time, code, precip, gust]) => ({
      t: Date.parse(time), code, precip, gust,
    } as HourPoint)),
  } as WeatherBundle;
}

test("uses upcoming same-day precipitation in the city's time zone", () => {
  const bundle = forecast([
    ["2026-12-22T16:00:00Z", 61, 1, 0],
    ["2026-12-22T18:00:00Z", 71, 1, 0],
    ["2026-12-22T20:00:00Z", 95, 2, 0],
  ]);
  assert.deepEqual(todayForecast(bundle, now), { kind: "snow", time: bundle.hourly[1].t });
});

test("uses the strongest remaining gust or falls back to the daily forecast", () => {
  const bundle = forecast([
    ["2026-12-22T17:00:00Z", 61, 0, 45],
    ["2026-12-22T19:00:00Z", 2, 0, 58],
    ["2026-12-22T20:00:00Z", 61, 2, 70],
  ]);
  assert.deepEqual(todayForecast(bundle, now), { kind: "gust", speed: 58, time: bundle.hourly[1].t });
  assert.deepEqual(todayForecast(bundle, Date.parse("2026-12-22T19:30:00Z")), { kind: "daily", code: 2, high: 28 });
  assert.equal(todayForecast(bundle, Date.parse("2026-12-22T20:00:00Z")), null);
});

test("reports an end window only at a consecutive dry forecast hour", () => {
  const bundle = forecast([
    ["2026-12-22T17:00:00Z", 61, 2, 0],
    ["2026-12-22T18:00:00Z", 61, 1, 0],
    ["2026-12-22T19:00:00Z", 2, 0, 0],
  ]);
  assert.deepEqual(todayForecast(bundle, now), {
    kind: "rain", time: bundle.hourly[0]!.t, end: bundle.hourly[2]!.t,
  });
  bundle.hourly.splice(1, 1);
  assert.deepEqual(todayForecast(bundle, now), { kind: "rain", time: bundle.hourly[0]!.t });
});
