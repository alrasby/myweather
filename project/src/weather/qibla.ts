/** Great-circle initial bearing to the Kaaba, degrees clockwise from geographic north. */
const KAABA_LAT = 21.4224779;
const KAABA_LON = 39.8251832;
const RAD = Math.PI / 180;

export function qiblaBearing(lat: number, lon: number): number | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const a = lat * RAD;
  const b = KAABA_LAT * RAD;
  const d = (KAABA_LON - lon) * RAD;
  const y = Math.sin(d) * Math.cos(b);
  const x = Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d);
  // At the Kaaba or its antipode an initial bearing cannot be defined.
  if (Math.hypot(x, y) < 1e-12) return null;
  return ((Math.atan2(y, x) / RAD) % 360 + 360) % 360;
}

/** Works only when the device heading is referenced to true geographic north. */
export function relativeQiblaDirection(bearing: number, trueHeading: number): number {
  return ((bearing - trueHeading) % 360 + 360) % 360;
}

/** Surface great-circle distance to the Kaaba, in kilometres (mean Earth radius). */
export function distanceToMeccaKm(lat: number, lon: number): number | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const a = Math.sin((KAABA_LAT - lat) * RAD / 2) ** 2
    + Math.cos(lat * RAD) * Math.cos(KAABA_LAT * RAD)
    * Math.sin((KAABA_LON - lon) * RAD / 2) ** 2;
  // Clamp rounding at coincident and antipodal positions.
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, a))));
}

/** Smallest clockwise turn to the target, with an exact half-turn to the right. */
export function qiblaTurn(bearing: number, heading: number): number {
  const clockwise = relativeQiblaDirection(bearing, heading);
  return clockwise > 180 ? clockwise - 360 : clockwise;
}

export const QIBLA_ALIGNMENT_DEGREES = 5;
