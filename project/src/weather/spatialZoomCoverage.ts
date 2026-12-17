/** A completed ECMWF tile set is valid only for its actual Leaflet zoom.
 * After pinch/zoom the old tiles are rendered at a different grid zoom and
 * can no longer authorize a "complete source" or be blended with the new
 * requested hour. Keep it until the gesture settles, then invalidate once.
 */
export function spatialZoomNeedsNewCoverage(
  completedZoom: number | null, currentZoom: number,
): boolean {
  return completedZoom !== null && Number.isFinite(completedZoom) &&
    Number.isFinite(currentZoom) && Math.abs(completedZoom - currentZoom) > 0.01;
}

/** Expand a complete viewport to the edges of its certified tiles. The
 * coverage check already required every tile intersecting the viewport. */
export function spatialZoomCaptureBounds(
  min: { x: number; y: number }, max: { x: number; y: number },
  tile: { x: number; y: number }, zoom: number,
) {
  if (![min.x, min.y, max.x, max.y, tile.x, tile.y, zoom].every(Number.isFinite) ||
      tile.x <= 0 || tile.y <= 0 || max.x <= min.x || max.y <= min.y) return null;
  const left = Math.floor(min.x / tile.x) * tile.x;
  const right = Math.ceil(max.x / tile.x) * tile.x;
  const top = Math.max(0, Math.floor(min.y / tile.y) * tile.y);
  const bottom = Math.min(256 * 2 ** zoom, Math.ceil(max.y / tile.y) * tile.y);
  return bottom > top ? { left, top, right, bottom } : null;
}
