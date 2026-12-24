import { bracketForecastTime } from "./modelFrameTimeline";
import type { ImageOverlay, Map as LeafletMap } from "leaflet";
import { omProtocol, type Bounds, type OmProtocolSettings } from "@openmeteo/weather-map-layer";
import { pinnedSpatialTileUrl, type PinnedSpatialRun } from "./spatialRun";
import { spatialTileLatitude } from "./spatialRasterColor";

const zoom = 0;
// The overview only bridges gestures. Detailed ECMWF tiles retain their
// own sampling resolution when they take over.
const tileSize = 256;
const maxOverviewZoom = 6;
const lookAhead = 1;
const cacheName = "taqsi-ecmwf-preview-v1";
const cacheLimit = 12;
const variables = ["cloud_cover", "precipitation", "snowfall_water_equivalent"] as const;
type ForecastWindow = { bounds: Bounds; left: number; top: number; right: number; bottom: number };

function forecastWindow(lat: number, lon: number): ForecastWindow {
  const normalized = ((lon + 180) % 360 + 360) % 360;
  const left = Math.max(0, Math.min(128, (Math.floor(normalized / 45) - 3) * 32));
  const top = lat >= 0 ? 0 : 80;
  const right = left + 128;
  const bottom = top + 176;
  return { left, top, right, bottom, bounds: [
    left / tileSize * 360 - 180, spatialTileLatitude(bottom / tileSize, zoom),
    right / tileSize * 360 - 180, spatialTileLatitude(top / tileSize, zoom),
  ] };
}

type Frame = { overlay: ImageOverlay; opacity: number; url: string };

export class SpatialOverview {
  private run: PinnedSpatialRun | null = null;
  private frames = new Map<number, Frame>();
  private pending = new Map<number, AbortController>();
  private cacheMisses = new Set<number>();
  private region: ForecastWindow | null = null;
  private wanted: number | null = null;
  private retryAt = 0;
  private active = false;

  constructor(
    private map: LeafletMap, private leaflet: typeof import("leaflet"),
    private settings: OmProtocolSettings,
    private changed: () => void,
  ) {}

  coversView(): boolean {
    if (this.map.getZoom() > maxOverviewZoom || !this.region) return false;
    const [west, south, east, north] = this.region.bounds;
    const view = this.map.getBounds();
    return view.getWest() >= west && view.getEast() <= east &&
      view.getSouth() >= south && view.getNorth() <= north;
  }

  ready(step: number): boolean {
    return (this.frames.get(step)?.overlay.getElement()?.naturalWidth ?? 0) > 0;
  }

  visibleTimes(): number[] {
    return [...this.frames].filter(([, frame]) => frame.opacity > 0.01)
      .map(([step]) => this.run!.validTimes[step]!);
  }

  private bracket(ms: number): { i: number; f: number } | null {
    const times = this.run?.validTimes;
    if (!times?.length || !Number.isFinite(ms) || ms < times[0]! || ms > times[times.length - 1]!) return null;
    return bracketForecastTime(times, ms);
  }

  canPaint(ms: number, pair = false): boolean {
    const time = this.bracket(ms);
    return !!time && this.coversView() && this.ready(time.i) &&
      ((!pair && time.f <= 0.001) || this.ready(time.i + 1));
  }

  paint(ms: number, enabled: boolean): boolean {
    const { i: step, f: fraction } = this.bracket(ms) ?? { i: -1, f: 0 };
    const show = enabled && this.coversView() && this.ready(step);
    const next = show && this.ready(step + 1) ? fraction : 0;
    for (const [i, frame] of this.frames) {
      const opacity = show && i === step ? 1 - next : i === step + 1 ? next : 0;
      if (Math.abs(frame.opacity - opacity) > 0.001) {
        frame.overlay.setOpacity(opacity);
        frame.opacity = opacity;
      }
    }
    this.active = show;
    return show;
  }

  prime(ms: number, run: PinnedSpatialRun, allowNetwork: boolean) {
    if (this.map.getZoom() > maxOverviewZoom) return;
    if (this.run !== run) {
      this.clear();
      this.run = run;
    }
    const time = this.bracket(ms);
    if (!time) return;
    const { i: step } = time;
    const center = this.map.getCenter();
    const nextRegion = forecastWindow(center.lat, center.lng);
    if (!this.region || (!this.coversView() &&
        (this.region.left !== nextRegion.left || this.region.top !== nextRegion.top))) {
      this.clearFrames();
      this.region = nextRegion;
    }
    const region = this.region;
    this.wanted = step;
    for (const i of this.cacheMisses) if (i < step || i > step + lookAhead) this.cacheMisses.delete(i);
    for (const [i, frame] of this.frames) {
      if (i < step || i > step + lookAhead) {
        this.removeFrame(frame);
        this.frames.delete(i);
      }
    }
    // Fetch the initial pair together. Keep a rolling buffer ahead of
    // playback so a gesture can cross a forecast hour without a cold read.
    if (this.pending.size >= 1 || Date.now() < this.retryAt) return;
    const next = Array.from({ length: lookAhead + 1 }, (_, offset) => step + offset)
      .find(index => run.validTimes[index] !== undefined && !this.frames.has(index) && !this.pending.has(index) &&
        (allowNetwork || !this.cacheMisses.has(index)));
    if (next === undefined) return;
    const controller = new AbortController();
    this.pending.set(next, controller);
    const deadline = window.setTimeout(() => controller.abort(), 42_000);
    void this.load(next, run, controller, region, allowNetwork).then(image => {
      if (!image && !allowNetwork && !controller.signal.aborted && this.region === region) this.cacheMisses.add(next);
      if (!image || controller.signal.aborted || this.run !== run || this.region !== region ||
          this.wanted === null || next < this.wanted || next > this.wanted + lookAhead) return;
      const [w, s, e, n] = region.bounds;
      const url = URL.createObjectURL(image);
      const overlay = this.leaflet.imageOverlay(url, [[s, w], [n, e]], { pane: "wx-overview", opacity: 0 });
      const frame = { overlay, opacity: 0, url };
      this.frames.set(next, frame);
      overlay.on("load", this.changed);
      overlay.on("error", () => {
        if (this.frames.get(next) !== frame) return;
        this.frames.delete(next);
        this.removeFrame(frame);
        this.retryAt = Date.now() + 10_000;
      });
      overlay.addTo(this.map);
    }).catch((error: unknown) => {
      if (this.pending.get(next) === controller) {
        this.retryAt = Date.now() + 10_000;
        if (!controller.signal.aborted) console.warn("MyWeather: ECMWF overview frame unavailable", error);
      }
    }).finally(() => {
      window.clearTimeout(deadline);
      if (this.pending.get(next) === controller) {
        this.pending.delete(next);
        if (controller.signal.aborted) this.retryAt = Date.now() + 10_000;
      }
    });
  }

  private removeFrame(frame: Frame) {
    frame.overlay.remove();
    URL.revokeObjectURL(frame.url);
  }

  private clearFrames() {
    for (const controller of this.pending.values()) controller.abort();
    this.pending.clear();
    for (const frame of this.frames.values()) this.removeFrame(frame);
    this.frames.clear();
    this.cacheMisses.clear();
    this.wanted = null;
    this.active = false;
  }

  clear() {
    this.clearFrames();
    this.region = null;
    this.run = null;
    this.retryAt = 0;
    this.wanted = null;
    this.active = false;
  }

  get visible(): boolean { return this.active; }

  private async load(step: number, run: PinnedSpatialRun, controller: AbortController, region: ForecastWindow, allowNetwork: boolean) {
    const key = new URL("/.taqsi/forecast-preview", location.origin);
    key.search = new URLSearchParams({
      run: run.root, time: String(run.validTimes[step]), crop: region.bounds.join(","),
    }).toString();
    const cache = await globalThis.caches?.open(cacheName).catch(() => undefined);
    const hit = await cache?.match(key).catch(() => undefined);
    if (controller.signal.aborted) return;
    if (hit) return hit.blob();
    if (!allowNetwork) return;
    const image = await this.render(step, run, controller, region);
    if (!image || controller.signal.aborted) return;
    if (cache) {
      void cache.put(key, new Response(image, { headers: { "Content-Type": "image/png" } }))
        .then(async () => {
          const keys = await cache.keys();
          await Promise.all(keys.slice(0, Math.max(0, keys.length - cacheLimit)).map(old => cache.delete(old)));
        }).catch(() => { /* Keep the live raster usable if storage is unavailable. */ });
    }
    return image;
  }

  private async render(step: number, run: PinnedSpatialRun, controller: AbortController, region: ForecastWindow) {
    const canvas = document.createElement("canvas");
    canvas.width = region.right - region.left;
    canvas.height = region.bottom - region.top;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const settings: OmProtocolSettings = {
      ...this.settings,
      resolveRequest: (url, options) => {
        const resolved = this.settings.resolveRequest(url, options);
        return { ...resolved, dataOptions: { ...resolved.dataOptions, bounds: region.bounds } };
      },
    };
    const bands = await Promise.allSettled(variables.map(async variable => {
      const url = pinnedSpatialTileUrl(run, variable, step);
      const { data } = await omProtocol({
        url: `${url}&tile_size=${tileSize}/${zoom}/0/0`, type: "image",
      }, controller, settings);
      if (!(data instanceof ImageBitmap)) throw new Error("Missing ECMWF overview bitmap");
      return data;
    }));
    try {
      if (controller.signal.aborted) return;
      for (const [index, band] of bands.entries()) {
        if (band.status === "rejected") throw band.reason;
        if (band.value.width !== tileSize || band.value.height !== tileSize) throw new Error("Incomplete ECMWF tile");
        // Keep the broad cloud band subtle over satellite land and ocean.
        ctx.globalAlpha = index === 0 ? 0.85 : 1;
        ctx.drawImage(band.value, -region.left, -region.top);
      }
    } finally {
      for (const band of bands) if (band.status === "fulfilled") band.value.close();
    }
    return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  }
}
