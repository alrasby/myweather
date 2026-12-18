# Oman temperature check

This is a preliminary station comparison, not a global validation.
It samples NOAA Aviation Weather Center METAR temperatures in Oman
and the Open-Meteo Best Match 15-minute near-surface temperatures for
the reported station coordinates. Open-Meteo uses land-cell selection,
as in the app. METAR reports were deduplicated by station and observation
time and paired to the nearest 15-minute grid point, with a maximum gap
of five minutes in this sample.

The UTC observation window ran from 2026-12-17 06:50 to 2026-12-18 05:50.
Bias is model minus observation. Positive bias means the model was warmer.

| METAR station | Pairs | MAE (°C) | Bias (°C) |
| --- | ---: | ---: | ---: |
| OOMS, Muscat/Seeb | 24 | 1.06 | +0.65 |
| OOSA, Salalah | 24 | 1.91 | −1.84 |
| OOSH, Suhar | 24 | 1.20 | −0.10 |

Fahud (OOFD) yielded no reports in this feed window. The available samples
are from coastal airports. A spot check of the app's exact Open-Meteo
current endpoint returned model temperatures 2.0°C above, 1.9°C below,
and 1.2°C above the latest METAR at OOMS, OOSA, and OOSH respectively,
with 25 minutes between the records. That gap limits the spot
comparison.

Retain Best Match and the existing app fallback. The Salalah result alone
cannot justify a location correction. A wider evaluation requires
independent inland and mountain observations, multiple weather regimes
and seasons, and regional validation before any global source change.

Sources: [NOAA Aviation Weather Center METAR API](https://aviationweather.gov/data/api/)
and [Open-Meteo Forecast API](https://open-meteo.com/en/docs).
