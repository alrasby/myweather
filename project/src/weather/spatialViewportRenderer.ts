/** Bounded, reversible ECMWF raster backend for non-isolated Android WebView.
 *
 * Open-Meteo still performs all .om range reads and variable derivations.
 * We request an arrayBuffer/empty vector through upstream for EVERY requested
 * viewport before selecting its decoded state. This is a cheap no-raster
 * operation after the first read, but critically verifies that the data
 * covers the latest map bounds (an older shortcut reused an obsolete state).
 * Its decoded state is copied once to a persistent viewport worker and
 * reused across several tiles.
 * A worker or memory failure fails over to the official OM raster renderer.
 *
 * No dependency patches, alternative weather providers or fabricated pixels.
 */
import { currentBounds, getProtocolInstance, omProtocol } from "@openmeteo/weather-map-layer";
import { SpatialAdmissionError, SpatialRenderAdmission } from "./spatialRenderAdmission.ts";
import { SpatialDatasetKeys, captureSpatialWorkerData } from "./spatialDatasetKeys.ts";
import { SpatialRangeFlights } from "./spatialRangeFlights.ts";
import type { OmProtocolSettings, OmUrlState, RenderableColorScale, Bounds } from "@openmeteo/weather-map-layer";

type ReadKey = string;
type RasterTask = { z: number; x: number; y: number; size: number };
export const SPATIAL_WORKER_VARIABLES = ["cloud_cover", "precipitation", "snowfall_water_equivalent"] as const;
type SpatialVariable = typeof SPATIAL_WORKER_VARIABLES[number];
// Three resident ECMWF fields, but at most two active raster jobs.
export const MAX_ACTIVE_SPATIAL_WORKERS = 2;
/** Keep model-hour data hot for up to six intervening tiles / 550ms.
 * After that the oldest queued raster wins; no hour can be starved. */
export function nextSpatialWorkerJob(
  jobs: readonly { variable: SpatialVariable; dataKey?: string; queuedAt?: number; frame?: number | null }[],
  slots: readonly { variable: SpatialVariable; busy: boolean; cache?: ReadonlyMap<string, number> }[],
  nowMs = performance.now(),
  requestedFrame: number | null = null,
): { job: number; slot: number } | null {
  // Give queued tiles of the visible forecast hour precedence over optional
  // next-hour work, without cancelling reads or raising worker concurrency.
  const currentRunnable = requestedFrame !== null && jobs.some(job =>
    job.frame === requestedFrame && slots.some(s => !s.busy && s.variable === job.variable));
  const eligible = (frame?: number | null) => !currentRunnable || frame === requestedFrame;
  let first: { job: number; slot: number } | null = null;
  for (let i = 0; i < jobs.length; i++) {
    if (!eligible(jobs[i]!.frame)) continue;
    const slot = slots.findIndex(s => !s.busy && s.variable === jobs[i]!.variable);
    if (slot >= 0) { first = { job: i, slot }; break; }
  }
  if (!first) return null;
  const oldest = jobs[first.job]!;
  if (oldest.dataKey && slots[first.slot]?.cache?.has(oldest.dataKey)) return first;
  if (oldest.queuedAt == null || nowMs - oldest.queuedAt >= 550) return first;
  for (let i = first.job + 1; i < Math.min(jobs.length, first.job + 7); i++) {
    const job = jobs[i]!;
    if (!eligible(job.frame)) continue;
    const slot = slots.findIndex(s => !s.busy && s.variable === job.variable &&
      !!job.dataKey && !!s.cache?.has(job.dataKey));
    if (slot >= 0) return { job: i, slot };
  }
  return first;
}
type TileJob = { id: number; state: OmUrlState; dataKey: string; variable: SpatialVariable;
  queuedAt: number; frame: number | null; values: Float32Array; scaleFactor?: number; palette: Palette;
  tile: RasterTask; signal: AbortSignal; resolve: (value: ImageBitmap) => void;
  reject: (error: Error) => void; started: boolean; onAbort: () => void };
type Palette = { breakpoints: number[]; colors: number[][] };
type Slot = { worker: Worker; variable: SpatialVariable; cache: Map<string, number>; busy: TileJob | null;
  bytes: number; watchdog?: ReturnType<typeof setTimeout> };
type Reply = { type: "rendered"; id: number; bitmap: ImageBitmap; durationMs: number } |
  { type: "error"; id: number; error: string };
export type ViewportFallbackReason = "missingData" | "oversizedData" | "admissionSaturated" |
  "admissionDeadline" | "workerFailure" | "other";
export type ViewportFallbackReasons = Record<ViewportFallbackReason, number>;
export type ViewportRendererStats = {
  mode: "worker-cache" | "legacy";
  workerTiles: number; fallbackTiles: number; datasetCopies: number; datasetReuses: number;
  datasetReadJoins: number;
  datasetEvictions: number; workerSlots: number; capturedReadRecoveries: number;
  queued: number; peakWaiting: number; reasons: ViewportFallbackReasons;
  readP50Ms: number | null; readP95Ms: number | null; workerQueueP95Ms: number | null;
  /** Reuses of source-verified decoded data covering the exact aligned viewport. */
  certifiedStateReuses?: number;
  renderP50Ms: number | null; renderP95Ms: number | null;
};
export function classifyViewportFailure(error: unknown): ViewportFallbackReason {
  if (error instanceof SpatialAdmissionError)
    return error.reason === "saturated" ? "admissionSaturated" :
      error.reason === "deadline" ? "admissionDeadline" : "workerFailure";
  if (error instanceof Error && (/worker|viewport-data|model-data-evicted/i).test(error.message))
    return "workerFailure";
  return "other";
}
// ECMWF IFS HRES uses a reduced Gaussian grid of up to 6,599,680
// Float32 values (26,398,720 bytes = 25.18 MiB). The old 24 MiB
// cutoff rejected full-latitude-band data and forced legacy rendering
// on >100 tiles during a single real-device test. 32 MiB covers the
// COMPLETE provider grid with only +8 MiB possible per worker.
export const MAX_WORKER_DATA = 32 * 1024 * 1024;
export const ECMWF_IFS_FULL_GRID_BYTES = 6_599_680 * Float32Array.BYTES_PER_ELEMENT;
const MAX_PENDING_TILES = 40;
const RENDER_DEADLINE_MS = 20000;
const tileSuffix = /\/(\d+)\/(\d+)\/(\d+)$/;

function pctl(input: number[], fraction: number): number | null {
  if (!input.length) return null;
  const sorted = [...input].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(sorted.length * fraction) - 1]!);
}
export function parseSpatialRasterTile(url: string): { key: ReadKey; file: string;
  variable: string; frame: number | null; tile: RasterTask } | null {
  const m = url.match(tileSuffix);
  if (!m) return null;
  const key = url.slice(0, m.index);
  if (!key.startsWith("om://")) return null;
  const queryAt = key.indexOf("?");
  if (queryAt < 0) return null;
  const params = new URLSearchParams(key.slice(queryAt + 1));
  const variable = params.get("variable");
  if (!["cloud_cover", "precipitation", "snowfall_water_equivalent"].includes(variable ?? "")) return null;
  const size = Number(params.get("tile_size") || 512);
  const tile = { z: Number(m[1]), x: Number(m[2]), y: Number(m[3]), size };
  if (![tile.z, tile.x, tile.y, tile.size].every(Number.isInteger) ||
    tile.z < 0 || tile.z > 16 || tile.size < 256 || tile.size > 1024) return null;
  const time = params.get("time_step")?.match(/^valid_times_(\d+)$/);
  const frame = time ? Number(time[1]) : null;
  return { key, file: key.slice(5, queryAt), variable: variable!, frame, tile };
}
export function shouldUseViewportWorker(native: boolean, isolated: boolean, workerSupported: boolean,
  legacyOverride: boolean): boolean {
  return native && !isolated && workerSupported && !legacyOverride;
}

/** Do not trust any previously cached model variable until upstream has
 * checked the current bounds and (if needed) fetched the NEW viewport.
 * Exported as a pure async seam so stale-state reuse is regression-tested. */
export async function resolveCurrentSpatialState<T>(
  ensureCurrentBounds: () => Promise<unknown>,
  readState: () => T | null,
): Promise<T | null> {
  await ensureCurrentBounds();
  return readState();
}
/** The exact .om read can complete while Leaflet replaces stateByKey with a
 * newer viewport. Prefer the state captured for this specific request, not
 * an unrelated newer state. Reuse upstream's ordinary loaded-state lookup
 * when a concurrent request already owned the read. */
/** A decoded variable/file alone does NOT prove that the values cover the
 * current region. A fast continental pan can replace the viewport while an
 * older fetch completes; painting its partial window produces missing strips
 * and rectangular islands despite successful tileload events.
 * Respect the same bounded-window inclusion policy as upstream's state cache. */
export function spatialStateCoversBounds(
  available: readonly number[] | undefined,
  wanted: readonly number[] | null | undefined,
): boolean {
  if (!wanted) return true;
  if (!available) return true; // Data decoded for the full model, no crop.
  if (available.length !== 4 || wanted.length !== 4 ||
      !available.every(Number.isFinite) || !wanted.every(Number.isFinite)) return false;
  const eps = 1e-5;
  return available[0]! <= wanted[0]! + eps &&
    available[1]! <= wanted[1]! + eps &&
    available[2]! >= wanted[2]! - eps &&
    available[3]! >= wanted[3]! - eps;
}
export function chooseLoadedSpatialState(
  captured: OmUrlState | null,
  states: Iterable<OmUrlState>,
  file: string,
  variable: string,
  wantedBounds?: readonly number[] | null,
): OmUrlState | null {
  const valid = (s: OmUrlState | null) => !!s &&
    s.omFileUrl === file && s.dataOptions.variable === variable &&
    spatialStateCoversBounds(s.dataOptions.bounds, wantedBounds) &&
    !!s.data?.values;
  if (valid(captured)) return captured;
  for (const state of Array.from(states).reverse()) if (valid(state)) return state;
  return null;
}
/** Pin a read's data reference before an independent async tile renderer
 * can observe an upstream state-map eviction. This copies only a small state
 * object, never the decoded Float32Array. */
export function pinLoadedSpatialState(state:OmUrlState|null):OmUrlState|null {
 const data=state?.data;
 return data?.values ? {...state!,data} : null;
}
/** Skip a redundant upstream .om read only if a RESIDENT decoded state proves
 * complete geographic inclusion of the current tile-aligned viewport.
 * Earlier shortcuts that matched file/variable only exposed stale continent
 * rasters. No guessed bounds, partial windows, or unloaded sources are valid.
 * Caller must snapshot currentBounds synchronously before using this.
 */
export function certifiedResidentSpatialState(
  states: Iterable<OmUrlState>, file: string, variable: string,
  wanted: readonly number[] | null | undefined, expectedDeltaHours: number,
): OmUrlState | null {
  // Only immutable pinned HOUR files qualify. Legacy latest.json capture
  // may resolve several valid_times_N frames through ONE URL and is never
  // safe to reuse by filename alone.
  if (!/\/\d{4}-\d{2}-\d{2}T\d{4}\.om$/.test(file) ||
      !Number.isFinite(expectedDeltaHours) || expectedDeltaHours <= 0 ||
      !wanted || wanted.length !== 4 || !wanted.every(Number.isFinite) ||
      wanted[0]! >= wanted[2]! || wanted[1]! >= wanted[3]!) return null;
  const candidate = chooseLoadedSpatialState(null, states, file, variable, wanted);
  // Undefined / malformed data bounds have no explicit crop certificate.
  // Let the official source reader confirm validity instead of guessing.
  if (!candidate?.dataOptions.bounds || candidate.dataOptions.bounds.length !== 4 ||
      !candidate.dataOptions.bounds.every(Number.isFinite) ||
      candidate.dataOptions.deltaTimeHours !== expectedDeltaHours) return null;
  return pinLoadedSpatialState(candidate);
}
function paletteOf(settings: OmProtocolSettings, variable: string): Palette | null {
  const scale = settings.colorScales[variable] as RenderableColorScale | undefined;
  if (!scale || scale.type !== "breakpoint" || !scale.breakpoints.length ||
      scale.colors.length !== scale.breakpoints.length) return null;
  return { breakpoints: scale.breakpoints, colors: scale.colors };
}

/** Cache keys must include exact source/run/hour and proven geography.
 * The SAME variable can represent a completely different region after pan. */
export function spatialDatasetFlightKey(
  tileRequestKey:string,bounds:readonly number[]|null,
):string {
  return tileRequestKey+"|bounds="+(bounds?JSON.stringify(bounds):"global");
}

export class SpatialViewportRenderer {
  private slots: Slot[] = [];
  private jobs: TileJob[] = [];
  private serial = 0;
  private readonly datasetKeys = new SpatialDatasetKeys();
  /** Share source dataset validation across simultaneous Leaflet raster tiles. */
  private readonly datasetFlights = new SpatialRangeFlights<OmUrlState|null>();
  private samples: number[] = [];
  private readSamples: number[] = [];
  private workerQueueSamples: number[] = [];
  private readonly currentFrame: () => number | null;
  private copied = 0;
  private reused = 0;
  private evicted = 0;
  private recovered = 0;
  private certifiedReuses = 0;
  private completed = 0;
  private fallbackCount = 0;
  private reasons: ViewportFallbackReasons = {
    missingData: 0, oversizedData: 0, admissionSaturated: 0,
    admissionDeadline: 0, workerFailure: 0, other: 0,
  };
  // Two busy workers plus a bounded queue; overflow waits briefly instead
  // of immediately firing a second, legacy raster engine alongside ours.
  private admission = new SpatialRenderAdmission(MAX_PENDING_TILES + 2, 64, 15_000);
  private disabled = false;

  private readonly readBounds: () => Bounds | undefined;

  constructor(enable: boolean, currentFrame: () => number | null = () => null,
    readBounds: () => Bounds | undefined = () => currentBounds) {
    this.readBounds = readBounds;
    this.currentFrame = currentFrame;
    if (!enable || typeof Worker === "undefined") return;
    try {
      // Real-device QA: 189 large variable copies for 308 tiles, no worker
      // fallback. Two 32 MiB workers cannot retain all three IFS variables.
      // Retain a separate variable per worker while keeping CPU at two jobs.
      for (const variable of SPATIAL_WORKER_VARIABLES) {
        const worker = new Worker(new URL("./spatialViewportRaster.worker.ts", import.meta.url), { type: "module" });
        const slot: Slot = { worker, variable, cache: new Map(), busy: null, bytes: 0 };
        worker.onmessage = (event: MessageEvent<Reply>) => this.receive(slot, event.data);
        worker.onerror = () => this.disable(new Error("viewport-worker-error"));
        worker.onmessageerror = () => this.disable(new Error("viewport-worker-message"));
        this.slots.push(slot);
      }
    } catch {
      this.disable(new Error("viewport-worker-unavailable"));
    }
  }

  get active(): boolean { return !this.disabled && this.slots.length > 0; }
  snapshot(): ViewportRendererStats {
    return { mode: this.active ? "worker-cache" : "legacy", workerTiles: this.completed,
      fallbackTiles: this.fallbackCount, datasetCopies: this.copied,
      datasetReuses: this.reused, datasetReadJoins: this.datasetFlights.joined, datasetEvictions: this.evicted,
      workerSlots: this.slots.length, capturedReadRecoveries: this.recovered,
      queued: this.jobs.length + this.admission.waiting,
      peakWaiting: this.admission.peakWaiting, reasons: { ...this.reasons },
      readP50Ms: pctl(this.readSamples, 0.5), readP95Ms: pctl(this.readSamples, 0.95),
      workerQueueP95Ms: pctl(this.workerQueueSamples, 0.95),
      certifiedStateReuses: this.certifiedReuses,
      renderP50Ms: pctl(this.samples, 0.5), renderP95Ms: pctl(this.samples, 0.95) };
  }
  readonly handler: typeof omProtocol = async (params, abort, settings) => {
    const config = settings ?? undefined;
    if (!this.active || params.type !== "image" || !config) return omProtocol(params, abort, settings);
    const parsed = parseSpatialRasterTile(params.url);
    const palette = parsed && paletteOf(config, parsed.variable);
    if (!parsed || !palette) return omProtocol(params, abort, settings);
    try {
      const readStarted = performance.now();
      const state = await this.ensureDataset(parsed, abort, config);
      if (abort.signal.aborted) return { data: new ArrayBuffer(0) };
      this.readSamples.push(performance.now() - readStarted);
      if (this.readSamples.length > 90) this.readSamples.shift();
      if (!state?.data?.values) {
        this.fallback("missingData");
        return omProtocol(params, abort, config);
      }
      if (state.data.values.byteLength > MAX_WORKER_DATA) {
        this.fallback("oversizedData");
        return omProtocol(params, abort, config);
      }
      const bitmap = await this.render(state, palette, parsed.tile,
        parsed.variable as SpatialVariable, parsed.frame, abort.signal);
      if (abort.signal.aborted) { bitmap.close(); return { data: new ArrayBuffer(0) }; }
      return { data: bitmap };
    } catch (error) {
      if (abort.signal.aborted) return { data: new ArrayBuffer(0) };
      this.fallback(classifyViewportFailure(error));
      return omProtocol(params, abort, config);
    }
  };

  private fallback(reason: ViewportFallbackReason): void {
    this.fallbackCount++;
    this.reasons[reason]++;
  }

  private async ensureDataset(parsed: NonNullable<ReturnType<typeof parseSpatialRasterTile>>,
    controller: AbortController, config: OmProtocolSettings): Promise<OmUrlState | null> {
    // Capture the actual tile-aligned source bounds at request time; never
    // share a decoded field with an unrelated viewport or pinned model hour.
    const bounds = this.readBounds();
    const requestedBounds: Bounds | null = bounds ? [...bounds] : null;
    if (!controller.signal.aborted && parsed.frame === null) {
      const queryAt = parsed.key.indexOf("?");
      const deltaParam = queryAt < 0 ? null :
        new URLSearchParams(parsed.key.slice(queryAt + 1)).get("delta_time_hours");
      const deltaHours = deltaParam === null ? NaN : Number(deltaParam);
      const resident = certifiedResidentSpatialState(
        getProtocolInstance(config).stateByKey.values(),
        parsed.file, parsed.variable, requestedBounds, deltaHours,
      );
      if (resident) {
        this.certifiedReuses++;
        return resident;
      }
    }
    // Tile URL coordinates are intentionally omitted from the key: the
    // arrayBuffer operation verifies/loads the same .om variable+hour over
    // the same source bounds. Each consumer keeps its own AbortSignal;
    // cancellation only aborts the read when the LAST consumer leaves.
    const key = spatialDatasetFlightKey(parsed.key, requestedBounds);
    return this.datasetFlights.run(key, controller.signal, async (sharedSignal) => {
      const sharedController = new AbortController();
      const abort = () => sharedController.abort();
      sharedSignal.addEventListener("abort", abort, { once: true });
      if (sharedSignal.aborted) sharedController.abort();
      let captured: OmUrlState | null = null;
      const originalCallback = config.postReadCallback;
      const recordRead: NonNullable<OmProtocolSettings["postReadCallback"]> =
        (reader, data, state) => {
          originalCallback?.(reader, data, state);
          if (state.omFileUrl === parsed.file &&
              state.dataOptions.variable === parsed.variable && data.values) {
            // Only a shallow metadata snapshot; never copy ~26MB values here.
            captured = { ...state, data };
          }
        };
      try {
        const requestSettings: OmProtocolSettings = {
          ...config,
          // Freeze source bounds per read so a pan cannot change the crop
          // between admission, metadata resolution and the actual decode.
          resolveRequest: (url, settings) => {
            const request = config.resolveRequest(url, settings);
            return {
              ...request,
              dataOptions: { ...request.dataOptions, bounds: requestedBounds ?? undefined },
            };
          },
          postReadCallback: recordRead,
        };
        return await resolveCurrentSpatialState(
          () => omProtocol({
            url: `${parsed.key}/${parsed.tile.z}/${parsed.tile.x}/${parsed.tile.y}`,
            type: "arrayBuffer",
          }, sharedController, requestSettings),
          () => {
            if (sharedSignal.aborted) return null;
            const states = Array.from(getProtocolInstance(config).stateByKey.values());
            const live = chooseLoadedSpatialState(null, states,
              parsed.file, parsed.variable, requestedBounds);
            const resolved = chooseLoadedSpatialState(captured, states,
              parsed.file, parsed.variable, requestedBounds);
            if (captured && resolved === captured && !live) this.recovered++;
            return pinLoadedSpatialState(resolved);
          },
        );
      } finally {
        sharedSignal.removeEventListener("abort", abort);
        captured = null;
      }
    });
  }

  private async render(state: OmUrlState, palette: Palette, tile: RasterTask,
    variable: SpatialVariable, frame: number | null, signal: AbortSignal): Promise<ImageBitmap> {
    if (!this.active || !state.data?.values) throw new Error("worker-disabled");
    // Hold the exact decoded array reference BEFORE the admission await.
    // Upstream can evict state.data during a pan or hour change, but already
    // accepted raster jobs must not lose their input or force a legacy tile.
    const {values,dataKey,scaleFactor} = captureSpatialWorkerData(state,palette,this.datasetKeys);
    // A finite admission wait prevents congestion from silently switching
    // 40+ tiles to a different renderer during the same visible viewport.
    // Leaflet's AbortSignal drops obsolete pans while they are waiting.
    const release = await this.admission.acquire(signal);
    try {
      if (!this.active || signal.aborted) throw new DOMException("Aborted", "AbortError");
      // Decoded identity and scaling were captured before admission;
      // upstream can retire the state while this tile waits its turn.
      return await new Promise<ImageBitmap>((resolve, reject) => {
        const job: TileJob = { id: ++this.serial, state, dataKey, variable, frame,
          queuedAt: performance.now(), values, scaleFactor, tile, palette, signal,
          resolve, reject, started: false, onAbort: () => {} };
        job.onAbort = () => {
          const index = this.jobs.indexOf(job);
          if (index >= 0) this.jobs.splice(index, 1);
          // Ignore (and close) a bitmap completed after Leaflet has cancelled
          // this tile; never paint stale viewport pixels.
          reject(new DOMException("Aborted", "AbortError"));
          this.pump();
        };
        if (signal.aborted) { job.onAbort(); return; }
        signal.addEventListener("abort", job.onAbort, { once: true });
        this.jobs.push(job);
        this.pump();
      });
    } finally {
      release();
    }
  }
  private pump() {
    if (!this.active) return;
    let activeCount = this.slots.filter(slot => slot.busy !== null).length;
    while (activeCount < MAX_ACTIVE_SPATIAL_WORKERS && this.jobs.length > 0) {
      // Oldest runnable tile wins; no model-variable data is evicted merely
      // because a different layer had a free worker. CPU budget is unchanged.
      const next = nextSpatialWorkerJob(this.jobs,
        this.slots.map(slot => ({ variable: slot.variable, busy: slot.busy !== null,
          cache: slot.cache })), performance.now(), this.currentFrame());
      if (!next) break;
      const slot = this.slots[next.slot]!;
      const job = this.jobs.splice(next.job, 1)[0]!;
      if (job.signal.aborted) { job.onAbort(); continue; }
      this.workerQueueSamples.push(performance.now() - job.queuedAt);
      if (this.workerQueueSamples.length > 90) this.workerQueueSamples.shift();
      // This is the exact array held when the job was admitted; reading
      // state.data again after waiting would race upstream's LRU eviction.
      const values = job.values;
      try {
        if (!slot.cache.has(job.dataKey)) {
          while (slot.bytes + values.byteLength > MAX_WORKER_DATA && slot.cache.size) {
            const old = slot.cache.keys().next().value!;
            slot.bytes -= slot.cache.get(old)!;
            slot.cache.delete(old);
            slot.worker.postMessage({ type: "evict", key: old });
            this.evicted++;
          }
          slot.worker.postMessage({ type: "register", key: job.dataKey,
            grid: job.state.dataOptions.domain.grid, ranges: job.state.ranges,
            values, scaleFactor: job.scaleFactor, palette: job.palette });
          slot.cache.set(job.dataKey, values.byteLength);
          slot.bytes += values.byteLength;
          this.copied++;
        } else {
          const bytes = slot.cache.get(job.dataKey)!;
          slot.cache.delete(job.dataKey);
          slot.cache.set(job.dataKey, bytes);
          this.reused++;
        }
        slot.busy = job;
        activeCount++;
        job.started = true;
        slot.watchdog = setTimeout(() => this.disable(new Error("viewport-worker-timeout")),
          RENDER_DEADLINE_MS);
        slot.worker.postMessage({ type: "render", id: job.id, key: job.dataKey, ...job.tile });
      } catch {
        job.signal.removeEventListener("abort", job.onAbort);
        job.reject(new Error("viewport-worker-send"));
        this.disable(new Error("viewport-worker-send"));
        return;
      }
    }
  }
  private receive(slot: Slot, data: Reply) {
    const job = slot.busy;
    if (data.type === "error" && data.id === -1) { this.disable(new Error(data.error)); return; }
    if (!job || job.id !== data.id) {
      if (data.type === "rendered") data.bitmap.close();
      return;
    }
    slot.busy = null;
    if (slot.watchdog !== undefined) clearTimeout(slot.watchdog);
    slot.watchdog = undefined;
    job.signal.removeEventListener("abort", job.onAbort);
    if (data.type === "error") job.reject(new Error(data.error));
    else if (job.signal.aborted) data.bitmap.close();
    else {
      this.completed++;
      this.samples.push(data.durationMs);
      if (this.samples.length > 90) this.samples.shift();
      job.resolve(data.bitmap);
    }
    this.pump();
  }
  private disable(reason: Error) {
    if (this.disabled) return;
    this.datasetFlights.cancelAll();
    this.disabled = true;
    this.admission.close();
    for (const slot of this.slots) {
      if (slot.watchdog !== undefined) clearTimeout(slot.watchdog);
      slot.watchdog = undefined;
      if (slot.busy) { slot.busy.signal.removeEventListener("abort", slot.busy.onAbort);
        slot.busy.reject(reason); }
      slot.worker.terminate();
      slot.cache.clear();
    }
    this.slots = [];
    for (const job of this.jobs) {
      job.signal.removeEventListener("abort", job.onAbort);
      job.reject(reason);
    }
    this.jobs = [];
  }
  retireViewport() {
    // The map has already removed old Leaflet layers. Drop callbacks and
    // queued dataset requests for retired viewports, not just worker copies.
    this.datasetFlights.cancelAll();
    for (const job of this.jobs.splice(0)) {
      job.signal.removeEventListener("abort", job.onAbort);
      job.reject(new DOMException("Viewport retired", "AbortError"));
    }
  }
  clear() {
    this.retireViewport();
    for (const slot of this.slots) {
      slot.cache.clear();
      slot.bytes = 0;
      slot.worker.postMessage({ type: "clear" });
    }
  }
  dispose() { this.disable(new Error("viewport-renderer-disposed")); }
}
