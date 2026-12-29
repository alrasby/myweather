import { CLOUD, RAIN, SNOW } from "./ecmwfRasterPalette";
import type { ImageOverlay, Map as LeafletMap } from "leaflet";
import { spatialFrameReadyDuringRefresh, spatialCloudPreviewReady, modelVariablesReady, canVisuallyHoldSpatialTiles, SPATIAL_LAYER_COUNT } from "@/weather/modelTileReadiness";
import {mapForecastClock,type MapForecastClock} from "@/weather/mapForecastClock";
import { selectSpatialFramePlan, spatialStackKey } from "@/weather/modelFrameTimeline";
import { chooseWeatherSource } from "@/weather/modelSourceSwitch";
import { planSpatialRequests, canAdvanceSpatialTime, significantSpatialMove } from "@/weather/modelFrameQueue";
import { SpatialTileReveal, canStageSpatialRefresh, canHoldCertifiedSpatialViewport, softenSpatialTileArrival, shouldPolishSpatialArrival, type SpatialTileNode, type SpatialRasterView } from "@/weather/spatialTileReveal";
import { SpatialNativeQueue, spatialNativePriority } from "@/weather/spatialNativeQueue";
import {canRetainStartedEcmwfRange,certifiedAbortedEcmwfRange,matchesEcmwfByteRange} from "@/weather/spatialCanceledRange";
import { SpatialRangeCache } from "@/weather/spatialRangeCache";
import { SpatialRangeFlights } from "@/weather/spatialRangeFlights";
import { SpatialRateLimit, SpatialRateLimitError } from "@/weather/spatialRateLimit";
import { spatialTransferBytes } from "@/weather/spatialTransferMetrics";
import { pinSpatialRun, pinnedSpatialTileUrl, type PinnedSpatialRun } from "@/weather/spatialRun";
import { spatialTileOptions, spatialPhysicalTileSize, useCompactSpatialTiles } from "@/weather/spatialTilePolicy";
import { shouldReplanSpatialFrame, spatialCoverageChanged } from "@/weather/modelRenderPolicy";
import { spatialTileAlignedBounds, type SpatialBounds } from "@/weather/spatialViewportBounds";
import { retainedTileWorldXs, retainedWorldCoverage, spatialZoomCaptureBounds, spatialZoomNeedsNewCoverage, type RetainedTileFootprint } from "@/weather/spatialZoomCoverage";
import { readSpatialMetadata } from "@/weather/spatialMetadataWarmup";
import { decideSpatialViewport, type SpatialViewportDecision } from "@/weather/spatialViewportBudget";
import { spatialFrameTimedOut } from "@/weather/spatialWatchdog";
import { spatialLayerTiming, type SpatialLayerTiming } from "@/weather/spatialLayerTelemetry";
import { SpatialPerformance, type SpatialPerformanceSnapshot } from "@/weather/spatialPerformance";
import { SpatialViewportRenderer, type ViewportRendererStats } from "@/weather/spatialViewportRenderer";
import { SpatialRenderGeneration } from "@/weather/spatialRenderGeneration";
import { certifiedCurrentLeafletTiles, currentLeafletCoverage, type CachedRasterLayer, type CurrentTileCoverage } from "@/weather/spatialLeafletCoverage";
import { CapacitorHttp } from "@capacitor/core";
import { LruBlockCache } from "@openmeteo/file-reader";
import {
  addLeafletProtocolSupport,
  defaultOmProtocolSettings,
  omProtocol,
  updateCurrentBounds,
} from "@openmeteo/weather-map-layer";

/**
 * غيوم ومطر وثلج من شبكة ECMWF نفسها (نحو ٩ كم).
 * على أندرويد يعيد Capacitor كتابة fetch ويكسر طلبات Range للملفات الثنائية،
 * فتبقى اللوحة فارغة. الطلبات المكانية تمرّ على fetch الأصلي للمتصفح.
 */

const META = "https://openmeteo.s3.amazonaws.com/data_spatial/ecmwf_ifs/latest.json";

export type WeatherDiagnosticMode = "all" | "cloud" | "rain" | "snow" | "fallback";
export type WeatherModelDiagnostics = {
  mode: WeatherDiagnosticMode;
  source: "spatial" | "fallback";
  spatialViewportPolicy?: SpatialViewportDecision;
  backend?: "ready-tiles" | "pilot-probing" | "om-on-device";
  pilotFailure?: string | null;
  tinyModelObservations?: number;
  frame: number;
  requestedFrame: number;
  displayedFrame: number | null;
  requestedValidTime: string | null;
  displayedValidTime: string | null;
  /** Source-backed frames participating in an authentic temporal blend. */
  compositedFrames?: { frame: number; validTime: string; opacity: number }[];
  /** Every actually contributing source hour with its OWN certified DOM
   * coverage. Base-hour coverage alone is insufficient at an hour rollover. */
  compositedViewportCoverage?: {
    frame: number;
    validTime: string;
    opacity: number;
    coverage: CurrentTileCoverage[];
  }[];
  blendFraction?: number;
  holdingPreviousFrame: boolean;
  /** A certified same-zoom source is held while nearby tile edges refresh. */
  viewportHeld?: boolean;
  lastZoomTransition?: { validTime: string; visibleMs: number; reason: string } | null;
  zoomSnapshot?: { visible: boolean; overlaps?: boolean; validTime: string | null; visibleMs: number };
  /** Number of truly overlapping source holds in this renderer session. */
  viewportHoldActivations?: number;
  /** Same-zoom pans that avoided unconditional opacity-zero reset. */
  sameZoomPanPreserved?: number;
  loaded: boolean[];
  tileCounts: number[];
  /** Actual current Leaflet DOM raster coverage, unlike cumulative tileCounts. */
  currentTileCoverage?: CurrentTileCoverage[];
  stagedTileCount?: number;
  errors: number[];
  /** Actual sum of visible source-frame weights, NOT the requested base frame. */
  visibleOpacity: number;
  requestedFrameOpacity?: number;
  metadataAvailable: boolean;
  modelRunPinned: boolean;
  modelRunReferenceTime: string | null;
  error: string | null;
  cacheHits: number;
  nativeReads: number;
  sharedRangeReads: number;
  activeSharedRanges: number;
  activeFileProbes: number;
  sharedFileProbes: number;
  layerTimings: SpatialLayerTiming[];
  loadingFrames: number[];
  loadingFrameTimings?: { frame: number; validTime: string | null; layers: SpatialLayerTiming[] }[];
  cacheEligible: number;
  cacheStored: number;
  cacheRejected: number;
  /** Fully received, exactly validated native ranges saved after viewport cancellation. */
  canceledRangesRecovered: number;
  performance: SpatialPerformanceSnapshot;
  viewportRenderer: ViewportRendererStats;
  rateLimitedResponses: number;
  rateLimitRemainingMs: number;
  viewportTransition?: { zoom: number; firstCoverageMs: number | null; firstCompleteMs: number | null } | null;
  successorPreparation?: { started: number; completed: number };
  startupMs: { metadata: number | null; firstCloudReady: number | null; firstCompleteReady: number | null };
};

type AnyLayer = {
  addTo: (map: LeafletMap) => AnyLayer;
  remove: () => void;
  on: (event: string, fn: (ev?: { tile?: HTMLElement }) => void) => void;
  /** Leaflet GridLayer's authoritative current-queue loading state. */
  isLoading?: () => boolean;
  getTileSize?: () => { x: number; y: number };
  setOpacity?: (opacity: number) => void;
  bringToFront?: () => void;
} & CachedRasterLayer;

type Adapter = {
  addProtocol: (name: string, handler: typeof omProtocol, settings?: ReturnType<typeof modelSettings>) => void;
  createTileLayer: (url: string, options?: Record<string, unknown>) => AnyLayer;
};

function modelSettings(readBounds: () => SpatialBounds | undefined) {
  const colorScales = {
    ...defaultOmProtocolSettings.colorScales,
    precipitation: RAIN,
    rain: RAIN,
    snowfall_water_equivalent: SNOW,
    snowfall: SNOW,
    cloud_cover: CLOUD,
    cloud_cover_low: CLOUD,
    cloud_cover_mid: CLOUD,
    cloud_cover_high: CLOUD,
  };
  // Three current-hour variables, plus up to three during active playback.
  // Upstream defaults to TWO cached states; that evicts one of our three
  // variables every tile and can restart .om Range reads repeatedly.
  // Six entries retain one complete current/next-hour ECMWF frame pair,
  // still bounded independently of the native HTTP block cache.
  return {
    ...defaultOmProtocolSettings,
    // Match the upstream 8 MiB cache budget with fewer HTTP range requests.
    fileReaderConfig: {
      ...defaultOmProtocolSettings.fileReaderConfig,
      cache: new LruBlockCache(256 * 1024, 32),
    },
    colorScales,
    resolveRequest: ((url, settings) => {
      const request = defaultOmProtocolSettings.resolveRequest(url, settings);
      // The viewport already covers complete Leaflet tiles. Upstream's
      // extra snap derives latitude resolution from longitude width; a
      // dateline band spanning 360° otherwise becomes a full-globe read.
      return { ...request, dataOptions: { ...request.dataOptions, bounds: readBounds() } };
    }) as typeof defaultOmProtocolSettings.resolveRequest,
    maxStatesWithData: 6,
  };
}

function spatialUrl(url: string): boolean {
  return /openmeteo\.s3[.-]|data_spatial|\.om(?:\?|$)/i.test(url);
}

function requestUrl(input: RequestInfo | URL): string {
  if (input instanceof Request) return input.url;
  if (input instanceof URL) return input.href;
  return String(input);
}

function headerBag(input: RequestInfo | URL, init?: RequestInit): Headers {
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
  return headers;
}

function rangeLength(headers: Headers): number | null {
  const raw = headers.get("Range") ?? headers.get("range");
  const match = raw?.match(/bytes=(\d+)-(\d+)/i);
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return end - start + 1;
}

function decode64(raw: string): Uint8Array {
  const clean = raw.replace(/\s/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function headerName(key: string): boolean {
  return /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(key);
}

function bytesOf(data: unknown, method: string): Uint8Array {
  if (method === "HEAD" || data == null) return new Uint8Array();
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (Array.isArray(data) && data.every((n) => typeof n === "number")) return Uint8Array.from(data as number[]);
  if (typeof data === "string") {
    const trimmed = data.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) return new TextEncoder().encode(data);
    try {
      return decode64(data);
    } catch {
      return new TextEncoder().encode(data);
    }
  }
  return new TextEncoder().encode(JSON.stringify(data));
}

function nativeApp(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

function responseFrom(status: number, headers: Headers, bytes: Uint8Array): Response {
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Response(bytes.byteLength ? body : null, { status: status || 0, headers });
}

// Six bounded native reads, with fair priority for visible cloud/rain ranges,
// prevent obsolete snowfall queues from delaying the first useful coverage.
// Do not raise concurrency or bypass provider cooldowns.
const spatialNativeQueue = new SpatialNativeQueue(6);
let currentSpatialReadFile: string | null = null;
const spatialPerformance = new SpatialPerformance();
const spatialRangeCache = new SpatialRangeCache();
const spatialRangeFlights = new SpatialRangeFlights<Response>();
const spatialLengthFlights = new SpatialRangeFlights<string | null>();
const spatialRateLimit = new SpatialRateLimit();
let spatialCacheHits = 0;
let spatialNativeReads = 0;
let spatialCacheEligible = 0;
let spatialCacheStored = 0;
let spatialCacheRejected = 0;
let spatialCanceledRangesRecovered = 0;
const spatialFileLengths = new Map<string, { value: string; expires: number }>();

/** Measure queue wait and native transport independently. These values do NOT
 * include OM-file WASM decoding or worker rasterization; the tileload probe
 * separately measures their combined end-to-end tile pipeline. */
async function measuredNativeRequest(
  signal: AbortSignal | undefined,
  options: Parameters<typeof CapacitorHttp.request>[0],
): Promise<Awaited<ReturnType<typeof CapacitorHttp.request>>> {
  const queued = performance.now();
  let started = queued;
  // Native reads already running cannot be stopped by a Leaflet abort.
  // Only complete small pinned ECMWF ranges are eligible for safe cache
  // warming; queued canceled requests must still be skipped.
  const requestHeaders = new Headers(options.headers);
  const retainCompleted = canRetainStartedEcmwfRange(
    options.url,options.method??"GET",requestHeaders.get("range"));
  try {
    const result = await spatialNativeQueue.run(signal, () => {
      started = performance.now();
      spatialRateLimit.assertAllowed();
      spatialNativeReads++;
      return CapacitorHttp.request(options);
    }, () => currentSpatialReadFile !== null && options.url.split("?")[0] === currentSpatialReadFile
      ? 2 : spatialNativePriority(options.url), retainCompleted);
    const retryAfter = Object.entries(result.headers ?? {})
      .find(([key]) => key.toLowerCase() === "retry-after")?.[1];
    spatialRateLimit.observe(result.status, retryAfter == null ? null : String(retryAfter));
    const bytes = spatialTransferBytes(options.method ?? "GET", result.status, result.headers ?? {}, result.data);
    spatialPerformance.networkRequest(
      started - queued, performance.now() - started,
      bytes, result.status >= 200 && result.status < 400,
    );
    return result;
  } catch (error) {
    // Some Capacitor native transports reject non-2xx responses instead
    // of resolving with a status object. Record a provider cooldown in
    // either case; never treat such a rejection as a reason to retry via WebView.
    if (error && typeof error === "object") {
      const info = error as { status?: unknown; headers?: Record<string, unknown> };
      const status = Number(info.status);
      if (status === 429 || status === 503) {
        const retryAfter = info.headers && Object.entries(info.headers)
          .find(([name]) => name.toLowerCase() === "retry-after")?.[1];
        spatialRateLimit.observe(status, retryAfter == null ? null : String(retryAfter));
      }
    }
    if (!(error instanceof SpatialRateLimitError)) spatialPerformance.networkRequest(started - queued, performance.now() - started, 0, false, !!signal?.aborted);
    throw error;
  }
}

async function pluginSpatial(url: string, init: RequestInit | undefined, headers: Headers): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const range = method === "GET" ? headers.get("range") : null;
  const key = range && /^bytes=\d+-\d+$/i.test(range) ? `${url}|${range}` : null;
  if (!key) return pluginSpatialUnshared(url, init, headers);
  // Separate consumers of one file range share the native fetch while their
  // abort signals remain independent. Return separate readable bodies.
  const response = await spatialRangeFlights.run(
    key, init?.signal ?? undefined,
    (signal) => pluginSpatialUnshared(url, { ...init, signal }, headers),
  );
  return response.clone();
}

async function pluginSpatialUnshared(url: string, init: RequestInit | undefined, headers: Headers): Promise<Response> {
  const bag: Record<string, string> = {};
  headers.forEach((value, key) => {
    if (headerName(key)) bag[key] = value;
  });
  bag["Accept-Encoding"] = "identity";
  const method = (init?.method ?? "GET").toUpperCase();
  const range = method === "GET" ? headers.get("range") : null;
  const cacheKey = range && /^bytes=\d+-\d+$/i.test(range) ? `${url}|${range}` : null;
  if (init?.signal?.aborted) throw new Error("spatial-request-aborted");
  const cached = cacheKey ? spatialRangeCache.get(cacheKey) : null;
  if (cached) {
    spatialCacheHits++;
    return responseFrom(cached.status, new Headers(cached.headers), cached.bytes);
  }
  if (cacheKey) spatialCacheEligible++;
  const result = await measuredNativeRequest(init?.signal ?? undefined, {
    url,
    method,
    headers: bag,
    responseType: method === "HEAD" ? "text" : "arraybuffer",
    connectTimeout: 20000,
    readTimeout: 25000,
  });
  const out = new Headers();
  for (const [key, value] of Object.entries(result.headers ?? {})) {
    if (value != null && headerName(key)) out.set(key, String(value));
  }
  const bytes = bytesOf(result.data, method);
  if (method === "HEAD" && !out.get("content-length")) {
    const total = await probeLength(url, headers, init?.signal ?? undefined);
    if (total) out.set("content-length", total);
  }
  const expect = rangeLength(headers);
  if (expect != null && bytes.byteLength !== expect) {
    throw new Error(`range ${bytes.byteLength}!=${expect}`);
  }
  if ((result.status || 0) >= 400 || result.status === 0) throw new Error(`spatial ${result.status}`);
  if (range && expect != null &&
      !matchesEcmwfByteRange(range, result.status, out.get("content-range"), bytes.byteLength)) {
    throw new Error("spatial-content-range-mismatch");
  }
  // All original callers may have left during the unabortable native read.
  // In that case never deliver a response, and only save source-backed bytes
  // if 206 Content-Range exactly matches the requested pinned .om interval.
  const canceled = !!init?.signal?.aborted;
  if (canceled && !certifiedAbortedEcmwfRange(
    url,method,range,result.status,out.get("content-range"),bytes.byteLength)) {
    throw new Error("spatial-request-aborted");
  }
  if (cacheKey && result.status === 206 && bytes.byteLength > 0) {
    const savedHeaders: Record<string, string> = {};
    out.forEach((value, key) => { savedHeaders[key] = value; });
    if (bytes.byteLength <= 512 * 1024) {
      spatialRangeCache.put(cacheKey, { bytes, status: 206, headers: savedHeaders });
      spatialCacheStored++;
      if (canceled) spatialCanceledRangesRecovered++;
    } else {
      spatialCacheRejected++;
    }
  } else if (cacheKey) {
    // Distinguish unique range requests from non-206/empty responses;
    // a low cache-hit count is not proof of a cache implementation bug.
    spatialCacheRejected++;
  }
  return responseFrom(result.status || 200, out, bytes);
}

async function probeLength(url: string, headers: Headers, signal?: AbortSignal): Promise<string | null> {
  const now = Date.now();
  // The .om metadata URL changes with each ECMWF run. A TTL alone does not
  // remove old Map entries; cap this process-level cache for long sessions.
  for (const [key, item] of spatialFileLengths) {
    if (item.expires <= now) spatialFileLengths.delete(key);
  }
  const cached = spatialFileLengths.get(url);
  if (cached) return cached.value;
  // The reader may query the same .om file length from several tiles
  // concurrently. Coalesce the native 0-0 probe, keeping callers abortable.
  return spatialLengthFlights.run(`length|${url}`, signal,
    (sharedSignal) => probeLengthUnshared(url, headers, sharedSignal));
}

async function probeLengthUnshared(url: string, headers: Headers, signal?: AbortSignal): Promise<string | null> {
  const bag: Record<string, string> = {};
  headers.forEach((value, key) => {
    if (headerName(key) && key.toLowerCase() !== "range") bag[key] = value;
  });
  bag.Range = "bytes=0-0";
  bag["Accept-Encoding"] = "identity";
  const result = await measuredNativeRequest(signal, {
      url,
      method: "GET",
      headers: bag,
      responseType: "text",
      connectTimeout: 15000,
      readTimeout: 15000,
  });
  const map = result.headers ?? {};
  for (const [key, value] of Object.entries(map)) {
    if (key.toLowerCase() !== "content-range" || value == null) continue;
    const total = String(value).match(/\/(\d+)\s*$/)?.[1];
    if (total) {
      if (!spatialFileLengths.has(url) && spatialFileLengths.size >= 48) {
        const oldest = spatialFileLengths.keys().next().value;
        if (oldest !== undefined) spatialFileLengths.delete(oldest);
      }
      spatialFileLengths.set(url, { value: total, expires: Date.now() + 90_000 });
      return total;
    }
  }
  return null;
}

/** يُستدعى بعد جسر كاباستور. بلا أثر في المتصفح العادي. */
export function installSpatialFetch(): void {
  const w = window as Window & { CapacitorWebFetch?: typeof fetch; __wxSpatial?: boolean };
  if (w.__wxSpatial) return;
  const native = nativeApp();
  w.__wxSpatial = true;
  const proxied = w.fetch.bind(w);
  const direct = (typeof w.CapacitorWebFetch === "function" ? w.CapacitorWebFetch : w.fetch).bind(w);
  w.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    if (!spatialUrl(url)) return proxied(input, init);
    if (!native && typeof w.CapacitorWebFetch !== "function") {
      spatialRateLimit.assertAllowed();
      const response = await direct(input, init);
      spatialRateLimit.observe(response.status, response.headers.get("Retry-After"));
      return response;
    }
    const headers = headerBag(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    if (native) {
      try {
        return await pluginSpatial(url, { ...init, method, signal }, headers);
      } catch (error) {
        // Never double-send a 429/Retry-After request through browser fallback:
        // that worsens provider throttling and delays the first real frame.
        if (error instanceof SpatialRateLimitError || spatialRateLimit.remainingMs() > 0) {
          throw new SpatialRateLimitError(spatialRateLimit.remainingMs());
        }
        // A cancelled Leaflet frame must never start another network request.
        if (signal?.aborted) throw new Error("spatial-request-aborted");
        /* Use browser transport only when the native bridge fails otherwise. */
      }
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 12000);
    const onAbort = () => ctrl.abort();
    signal?.addEventListener("abort", onAbort);
    try {
      const res = await direct(input, { ...init, signal: ctrl.signal });
      spatialRateLimit.observe(res.status, res.headers.get("Retry-After"));
      const expect = rangeLength(headers);
      if (expect == null) return res;
      const buf = await res.arrayBuffer();
      if (matchesEcmwfByteRange(headers.get("range"), res.status, res.headers.get("content-range"), buf.byteLength)) {
        return new Response(buf, { status: res.status, headers: res.headers });
      }
    } catch {
      /* بلا بديل سليم: تُحسب البلاطة فاشلة ويظهر الاحتياط */
    } finally {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
    throw new Error("spatial-fetch");
  };
}
function tileUrl(variable: string, index: number, run: PinnedSpatialRun | null): string {
  if (run) return pinnedSpatialTileUrl(run, variable, index);
  // Compatibility-only fallback for a provider missing reference_time.
  // The capture path must not be used for normal, valid ECMWF run metadata.
  const q = new URLSearchParams({
    time_step: `valid_times_${index}`,
    variable,
    interpolation: "linear",
    color_blend: "true",
  });
  return `om://${META}?${q.toString()}`;
}

export class ModelField {
  onLive: (() => void) | null = null;
  onMiss: (() => void) | null = null;
  /** Signal UI only when a genuinely different ECMWF hour dominates. */
  onClockFrameChanged: (() => void) | null = null;
  private lastClockFrame: number | null = null;

  private map: LeafletMap | null = null;
  private adapter: Adapter | null = null;
  private times: number[] = [];
  private pinnedRun: PinnedSpatialRun | null = null;
  private lastError: string | null = null;
  private base = 0;
  private blend = 0;
  private failedUntil = new Map<number, number>();
  private loading = new Set<number>();
  private pendingTimers = new Map<number, number>();
  private frames = new Map<number, { layers: AnyLayer[]; token: number; opacity: number; ready: boolean; coverageZoom: number | null; requestedZoom: number; invalidateZoom?: (zoom: number, force?: boolean) => void; revalidateCurrentTiles?: () => void; previewReady: boolean; previewMask: number; previewOpacityKey: string; coverageSnapshot?: () => CurrentTileCoverage[]; isCertifiedTile: (index: number, tile: object) => boolean; loaded: boolean[]; errored: Set<number>; tileCounts: number[]; errorCounts: number[]; layerStartedAt: number[]; layerFirstTileAt: number[]; layerLastTileAt: number[]; layerFinishedAt: number[]; snowStartTimer?: number; tileGates: SpatialTileReveal[]; renderGeneration: SpatialRenderGeneration; layerGeneration: number[]; revealTimer?: number; lastCertifiedView: SpatialRasterView | null; viewportHoldStartedAt: number; viewportHeld: boolean }>();
  private diagnosticMode: WeatherDiagnosticMode = "all";
  private spatialVisible = false;
  private lastDisplayedStep: number | null = null;
  private holdingPreviousFrame = false;
  private seq = 0;
  private orderKey = "";
  private visible = false;
  private playbackActive = false;
  private allowIdlePlaybackPrime = false;
  private idlePrimeBase: number | null = null;
  private preparedSuccessorStarts = 0;
  private preparedSuccessorCompletions = 0;
  private sourceBackedFallback = false;
  private fallbackForMissingHour = false;
  private lastSyncAt = 0;
  // Do not re-evaluate the same ECMWF tile scheduler every 50 ms while only
  // the forecast blend opacity changes. Tile load/error events and hour
  // changes still trigger scheduling immediately.
  private lastScheduledAt = 0;
  // Continuous pan refreshes must not reset the prefetch grace window every
  // time Leaflet emits another 'loading' for the same requested hour.
  private refreshBase: number | null = null;
  private refreshSince = 0;
  // A new visible viewport temporarily outranks speculative forecast hours.
  // Both flags are reset when the rain map is hidden/disposed.
  private viewportMoving = false;
  private viewportTransition: { zoom: number; startedAt: number; firstCoverageMs: number | null; firstCompleteMs: number | null } | null = null;
  private viewportHoldUntil = 0;
  private viewportHoldActivations = 0;
  private sameZoomPanPreserved = 0;
  private viewportSettleUntil = 0;
  private speculationResumeAt = 0;
  private viewportSettleTimer: number | null = null;
  private spatialBudget: SpatialViewportDecision = { allow: true, reason: "regional", rasterSize: 1024 };
  private protocolSettings: ReturnType<typeof modelSettings> | null = null;
  // Android WebView lacks SharedArrayBuffer: avoid showing cloud/rain/snow
  // one by one before a complete same-run ECMWF frame is ready.
  private compactSpatialTiles = false;
  private viewportRenderer: SpatialViewportRenderer | null = null;
  private ready: Promise<void> = Promise.resolve();
  private metadataAbort: AbortController | null = null;
  // First-session readiness timings are read-only and measured on device.
  // They are NOT claimed to isolate WASM decoding from worker rasterization.
  private attachedAt = 0;
  private metadataReadyMs: number | null = null;
  private firstCloudReadyMs: number | null = null;
  private firstCompleteReadyMs: number | null = null;
  private updateBoundsListener: (() => void) | null = null;
  private zoomSnapshot: { overlay: ImageOverlay; canvas: HTMLCanvasElement; makeBounds: typeof import("leaflet").latLngBounds; tiles: RetainedTileFootprint; time: number; visibleSince: number | null } | null = null;
  private retrySpatialMetadata: (() => void) | null = null;
  private metadataRetryAt = Infinity;
  private zoomStartListener: (() => void) | null = null;

  private lastZoomTransition: WeatherModelDiagnostics["lastZoomTransition"] = null;

  private clearZoomSnapshot(reason = "reset") {
    if (!this.zoomSnapshot) return;
    const { time, visibleSince } = this.zoomSnapshot;
    this.lastZoomTransition = {
      validTime: new Date(time).toISOString(),
      visibleMs: visibleSince === null ? 0 : Math.round(performance.now() - visibleSince),
      reason,
    };
    this.zoomSnapshot.overlay.remove();
    this.zoomSnapshot = null;
  }

  private retainedCoverage() {
    const map = this.map;
    const bounds = this.zoomSnapshot?.overlay.getBounds();
    if (!map || !bounds) return null;
    const { min, max } = map.getPixelBounds();
    if (!min || !max || max.x <= min.x || max.y <= min.y) return null;
    const nw = map.project(bounds.getNorthWest());
    const se = map.project(bounds.getSouthEast());
    return retainedWorldCoverage(
      { left: min.x, top: min.y, right: max.x, bottom: max.y },
      { left: nw.x, top: nw.y, right: se.x, bottom: se.y },
      map.getPixelWorldBounds()?.getSize().x ?? 256 * 2 ** map.getZoom(),
      this.zoomSnapshot?.tiles,
    );
  }

  private alignRetainedWorld() {
    const snapshot = this.zoomSnapshot;
    const coverage = this.retainedCoverage();
    if (!snapshot || !coverage?.overlaps || !coverage.shift) return;
    const { overlay } = snapshot;
    const bounds = overlay.getBounds();
    const shift = 360 * coverage.shift;
    overlay.setBounds(snapshot.makeBounds(
      [bounds.getSouth(), bounds.getWest() + shift],
      [bounds.getNorth(), bounds.getEast() + shift],
    ));
    overlay.setOpacity(1);
  }

  private hasRetainedPixels(requireComplete = false): boolean {
    const snapshot = this.zoomSnapshot;
    const coverage = this.retainedCoverage();
    return !!snapshot && snapshot.overlay.options.opacity !== 0 &&
      !!this.map?.hasLayer(snapshot.overlay) && snapshot.canvas.isConnected &&
      coverage?.shift === 0 && (requireComplete ? coverage.complete : coverage.overlaps);
  }

  hasZoomSnapshot(): boolean {
    return this.hasRetainedPixels(true);
  }

  private showRetainedPixels() {
    if (!this.zoomSnapshot || !this.retainedCoverage()?.overlaps) return;
    this.alignRetainedWorld();
    this.zoomSnapshot.overlay.setOpacity(1);
    this.zoomSnapshot.visibleSince ??= performance.now();
  }

  private moveStartListener: (() => void) | null = null;
  private moveEndListener: (() => void) | null = null;
  private moveListener: (() => void) | null = null;

  attach(L: unknown, map: LeafletMap) {
    this.viewportTransition = null;
    this.attachedAt = performance.now();
    this.metadataReadyMs = null;
    this.firstCloudReadyMs = null;
    this.firstCompleteReadyMs = null;
    installSpatialFetch();
    this.metadataAbort?.abort();
    if (this.map && this.updateBoundsListener) this.map.off("moveend", this.updateBoundsListener);
    this.clearZoomSnapshot();
    if (this.map && this.zoomStartListener) this.map.off("zoomstart", this.zoomStartListener);
    this.zoomStartListener = null;
    this.retrySpatialMetadata = null;
    this.metadataRetryAt = Infinity;
    if (this.map && this.moveStartListener) this.map.off("movestart", this.moveStartListener);
    if (this.map && this.moveEndListener) this.map.off("moveend", this.moveEndListener);
    if (this.map && this.moveListener) this.map.off("move", this.moveListener);
    this.viewportMoving = false;
    this.viewportHoldUntil = 0;
    if (this.viewportSettleTimer !== null) window.clearTimeout(this.viewportSettleTimer);
    this.viewportSettleTimer = null;
    this.viewportSettleUntil = 0;
    this.compactSpatialTiles = useCompactSpatialTiles(nativeApp(), globalThis.crossOriginIsolated === true);
    // A/B rollback for diagnosing vendor/device-specific worker regressions.
    // Never assume an experimental custom worker is available in every
    // Android System WebView. Missing/failed workers use official OM raster.
    let legacyOverride = false;
    try { legacyOverride = localStorage.getItem("myweather.ecmwfRenderer") === "legacy"; } catch { /* private storage */ }
    this.viewportRenderer?.dispose();
    let readBounds: SpatialBounds | undefined;
    this.viewportRenderer = new SpatialViewportRenderer(this.compactSpatialTiles && !legacyOverride,
      () => this.base, () => readBounds);
    this.map = map;
    this.spatialBudget = this.currentSpatialBudget();
    const metadataAbort = new AbortController();
    this.metadataAbort = metadataAbort;
    if (!map.getPane("wx-clouds")) {
      const clouds = map.createPane("wx-clouds");
      clouds.style.zIndex = "245";
      clouds.style.pointerEvents = "none";
    }
    if (!map.getPane("wx-model")) {
      const pane = map.createPane("wx-model");
      pane.style.zIndex = "260";
      pane.style.pointerEvents = "none";
    }
    // This must be installed BEFORE any OM tile layer is created. Without
    // updateCurrentBounds the OM reader defaults to the complete global
    // ECMWF grid for every requested forecast hour and all three variables.
    // The official Open-Meteo Leaflet example uses this exact hook.
    const updateBounds = () => {
      const bounds = map.getBounds();
      // Align the .om partial read to the ACTUAL Leaflet source tile grid.
      // Otherwise a canvas cached after a small pan contains transparent
      // rectangles outside the previous screen's bounded data window.
      readBounds = spatialTileAlignedBounds({
        west: bounds.getWest(), south: bounds.getSouth(),
        east: bounds.getEast(), north: bounds.getNorth(),
      }, map.getZoom(), spatialPhysicalTileSize(this.compactSpatialTiles, map.getZoom()));
      updateCurrentBounds(readBounds);
    };
    updateBounds();
    // Register before GridLayer moveend listeners: when pan/zoom finishes
    // update the data window before the new weather tiles are requested.
    map.on("moveend", updateBounds);
    this.updateBoundsListener = updateBounds;
    let origin: { lat: number; lng: number; zoom: number } | null = null;
    let latSpan = 0;
    let lonSpan = 0;
    let cancelledSpeculation = false;
    let lastSampleAt = 0;
    const onMoveStart = () => {
      if (!this.visible || this.viewportMoving) return;
      if (this.viewportSettleTimer !== null) {
        window.clearTimeout(this.viewportSettleTimer);
        this.viewportSettleTimer = null;
      }
      this.viewportSettleUntil = 0;
      this.speculationResumeAt = Date.now() + 1600;
      const b = map.getBounds();
      const center = map.getCenter();
      origin = { lat: center.lat, lng: center.lng, zoom: map.getZoom() };
      latSpan = Math.max(0.01, b.getNorth() - b.getSouth());
      lonSpan = Math.max(0.01, b.getEast() - b.getWest());
      const seam = 180 + 360 * Math.round((center.lng - 180) / 360);
      if (Math.abs(center.lng - seam) <= lonSpan) this.zoomStartListener?.();
      cancelledSpeculation = false;
      lastSampleAt = 0;
      this.viewportMoving = true;
      // Suspend new speculative scheduling during the gesture. The
      // geographically aware move handler retires a successor only on a
      // real change of region or zoom, including normalized world copies.
    };
    const onMove = () => {
      this.alignRetainedWorld();
      // A user jumping across continents must retire old-hour speculative
      // .om reads even when the visible hour is still decoding. The old
      // ready-only guard left huge stale future-hour datasets in flight,
      // competing with the viewport the user actually requested.
      if (!this.visible || !this.viewportMoving || !origin || cancelledSpeculation) return;
      const now = performance.now();
      if (now - lastSampleAt < 90) return;
      lastSampleAt = now;
      const center = map.getCenter();
      if (!significantSpatialMove(origin,
          { lat: center.lat, lng: center.lng, zoom: map.getZoom() }, latSpan, lonSpan)) return;
      cancelledSpeculation = true;
      // Cancel speculative *model hours* only on significant region changes.
      // Already rendered requested-hour tiles stay onscreen during movement.
      for (const step of [...this.loading]) {
        if (step !== this.base) this.discardFrame(step);
      }
    };
    const onMoveEnd = () => {
      // Evaluate FINAL camera displacement even if 'move' sampling was
      // throttled within 90ms (a fast fling can otherwise look "small").
      // A major same-zoom change must cause a genuinely new Leaflet tile
      // generation, not just reset counters on existing cached DOM tiles.
      if (origin && !cancelledSpeculation) {
        const center = map.getCenter();
        cancelledSpeculation = significantSpatialMove(origin,
          { lat: center.lat, lng: center.lng, zoom: map.getZoom() }, latSpan, lonSpan);
      }
      onMove();
      this.viewportMoving = false;
      if (origin && this.visible) {
        this.viewportTransition = { zoom: map.getZoom(), startedAt: performance.now(), firstCoverageMs: null, firstCompleteMs: null };
      }
      const previousZoom = origin?.zoom;
      origin = null;
      if (this.zoomSnapshot && !this.retainedCoverage()?.overlaps) {
        this.clearZoomSnapshot("insufficient-coverage");
        if (!this.spatialVisible) this.onMiss?.();
        this.onClockFrameChanged?.();
      }
      // Classify the transition before the sampling policy can empty the old
      // frame map. The requested viewport owns one retirement and one restart.
      const zoom = map.getZoom();
      const zoomChanged = (previousZoom !== undefined && spatialZoomNeedsNewCoverage(previousZoom, zoom)) ||
        [...this.frames.values()].some(frame => spatialZoomNeedsNewCoverage(frame.requestedZoom, zoom));
      if (zoomChanged) {
        this.zoomStartListener?.();
        this.showRetainedPixels();
      }
      const policyChanged = this.refreshSpatialBudget();
      if (zoomChanged || policyChanged) {
        this.showRetainedPixels();
        for (const step of [...this.frames.keys()]) this.discardFrame(step);
        this.orderKey = "";
        this.spatialVisible = false;
        this.holdingPreviousFrame = false;
        if (this.viewportSettleTimer !== null) window.clearTimeout(this.viewportSettleTimer);
        this.viewportSettleTimer = null;
        this.viewportSettleUntil = 0;
        this.speculationResumeAt = Date.now() + 1200;
        if (this.visible && !this.hasZoomSnapshot()) this.onMiss?.();
        this.pump();
        return;
      }
      // A seam pan can invalidate the current tile generation even when
      // Leaflet's zoom is unchanged. Keep the captured tiles until the
      // viewport has been re-certified, including across a following pinch.
      const currentFrame = this.frames.get(this.base);
      if (currentFrame?.coverageSnapshot?.().every(layer => layer.complete) !== true) {
        this.showRetainedPixels();
      }
      if (!this.spatialBudget.allow) return;
      // The next settled viewport is a single decoding generation. Repeated
      // moveend events during a continental fling must not immediately
      // restart and abort a new expensive current-hour .om read.
      // The first map placement has no visible forecast or speculative
      // successor to protect. Start its requested hour immediately.
      const settleMs = this.firstCompleteReadyMs === null ? 0 : 260;
      this.viewportSettleUntil = settleMs ? Date.now() + settleMs : 0;
      this.speculationResumeAt = Date.now() + 1200;
      if (this.viewportSettleTimer !== null) window.clearTimeout(this.viewportSettleTimer);
      this.viewportSettleTimer = window.setTimeout(() => {
        this.viewportSettleTimer = null;
        if (!this.visible || this.viewportMoving) return;
        this.viewportSettleUntil = 0;
        this.frames.get(this.base)?.revalidateCurrentTiles?.();
        this.pump();
      }, settleMs ? 275 : 0);
      // Every pan/zoom begins a new viewport generation. Old completed
      // cloud/rain/snow events must not authorize a new raster reveal.
      for (const frame of this.frames.values()) {
        frame.tileGates.forEach((gate) => gate.release());
        if (frame.revealTimer !== undefined) window.clearTimeout(frame.revealTimer);
        frame.revealTimer = undefined;
        // A Leaflet layer can remain in flight throughout a pan. Rebase
        // that layer's eventual 'load' event into the new viewport instead
        // of invalidating it forever and keeping ECMWF hidden by fallback.
        const incomplete = frame.loaded.flatMap((done, index) => done ? [] : [index]);
        const adopted = frame.renderGeneration.begin(incomplete);
        for (const index of incomplete) frame.layerGeneration[index] = adopted;
      }
      if (cancelledSpeculation) {
        // SAME-ZOOM continental panning must not force all three ECMWF
        // GridLayers to opacity=0. The previous code called
        // invalidateZoom(zoom,true) even when zoom/model hour were unchanged;
        // that alone caused a black-out and repeated fallback flicker.
        // Existing canvases remain georeferenced; the deferred full-viewport
        // proof will still reject tiles belonging to an old continent.
        for (const [step, frame] of this.frames) {
          if (step === this.base) continue;
          // A wrapped or backtracked pan can still end inside the coverage
          // of the prepared next hour. Reuse it only when every real tile
          // is certified for this exact viewport and zoom.
          const certifiedSuccessor = step === this.base + 1 &&
            frame.ready && !frame.viewportHeld && frame.coverageZoom === zoom &&
            frame.tileGates.every(gate => gate.pending === 0) &&
            frame.coverageSnapshot?.().every(layer => layer.complete);
          if (!certifiedSuccessor) this.discardFrame(step);
        }
        if (!this.frames.has(this.base)) {
          this.spatialVisible = false;
          this.onMiss?.();
        } else {
          this.sameZoomPanPreserved++;
          this.viewportHoldUntil = Date.now() + 450;
          this.refreshBase = this.base;
          this.refreshSince = Date.now();
        }
        if (this.visible) this.pump();
        return;
      }
      if (!this.visible || !this.frames.get(this.base)?.ready) {
        if (this.visible) this.pump();
        return;
      }
      // GridLayer's 'loading' may be emitted after this moveend callback.
      // Give it time to request the newly visible viewport before prefetch
      // can start again, without adding a periodic timer or another redraw.
      this.viewportHoldUntil = Date.now() + 450;
      this.refreshBase = this.base;
      this.refreshSince = Date.now();
      this.pump();
    };
    this.zoomStartListener = () => {
      if (this.diagnosticMode !== "all" || this.retainedCoverage()?.complete) return;
      const step = this.lastDisplayedStep;
      const frame = step === null ? undefined : this.frames.get(step);
      const time = step === null ? undefined : this.times[step];
      const zoom = map.getZoom();
      if (!frame || frame.opacity < 0.49 || time === undefined ||
          (!frame.ready && !frame.viewportHeld && !this.spatialVisible)) return;
      const pixels = map.getPixelBounds();
      const min = pixels.min;
      const max = pixels.max;
      if (!min || !max) return;
      const tileSize = frame.layers[0]?.getTileSize?.();
      if (!tileSize || !frame.layers.every(layer => {
        const size = layer.getTileSize?.();
        return size?.x === tileSize.x && size.y === tileSize.y;
      })) return;
      const capture = spatialZoomCaptureBounds(
        { x: min.x - tileSize.x, y: min.y - tileSize.y },
        { x: max.x + tileSize.x, y: max.y + tileSize.y }, tileSize, zoom);
      if (!capture) return;
      const { left, top, right, bottom } = capture;
      const width = right - left, height = bottom - top;
      const viewScale = Math.min(1, 1024 / Math.max(max.x - min.x, max.y - min.y));
      const pixelBudget = (max.x - min.x) * (max.y - min.y) * viewScale ** 2;
      const scale = Math.min(1, 1024 / Math.max(width, height), Math.sqrt(pixelBudget / (width * height)));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const leaflet = L as typeof import("leaflet");
      const pane = map.getPane("wx-zoom-weather") ?? map.createPane("wx-zoom-weather");
      pane.style.zIndex = "244";
      pane.style.pointerEvents = "none";
      try {
        const rasterLayers = frame.layers.map((layer, index) => {
          const tiles = new Map<string, { x: number; y: number; image: HTMLCanvasElement | HTMLImageElement }>();
          for (const tile of Object.values(layer._tiles ?? {})) {
            const coords = tile.coords;
            const image = tile.el;
            if (!tile.loaded || coords?.z !== zoom ||
                coords.x === undefined || coords.y === undefined ||
                image?.style?.visibility === "hidden" || image?.style?.opacity === "0" ||
                (!(image instanceof HTMLCanvasElement) && !(image instanceof HTMLImageElement)) ||
                !frame.isCertifiedTile(index, image)) continue;
            const y = coords.y * tileSize.y;
            if (y >= bottom || y + tileSize.y <= top) continue;
            for (const x of retainedTileWorldXs(coords.x * tileSize.x, tileSize.x, 256 * 2 ** zoom, left, right)) {
              tiles.set(`${x},${y}`, { x, y, image });
            }
          }
          return tiles;
        });
        const certified = [...rasterLayers[0]!.keys()].filter(key =>
          rasterLayers.every(tiles => tiles.has(key)));
        if (!certified.length) return;
        const tiles = certified.map(key => {
          const { x, y } = rasterLayers[0]!.get(key)!;
          return {
            left: (x - left) / width, right: (x + tileSize.x - left) / width,
            top: (y - top) / height, bottom: (y + tileSize.y - top) / height,
          };
        });
        // Preserve the previous capture unless the new one closes its gap.
        // A second gesture at the seam can expose a newly certified world
        // copy before the previous capture covers the moved viewport.
        if (this.zoomSnapshot && !retainedWorldCoverage(
          { left: min.x, top: min.y, right: max.x, bottom: max.y },
          capture, 256 * 2 ** zoom, tiles,
        ).complete) return;
        for (const layer of rasterLayers) {
          for (const key of certified) {
            const { x, y, image } = layer.get(key)!;
            ctx.drawImage(image, (x - left) * scale, (y - top) * scale,
              tileSize.x * scale, tileSize.y * scale);
          }
        }
        const bounds = leaflet.latLngBounds(
          map.unproject([left, top], zoom), map.unproject([right, bottom], zoom));
        // Keep the existing drawn canvas as a positioned Leaflet overlay.
        // Encoding PNG and waiting on a second image decode left an
        // interval with neither the retired grids nor the retained raster.
        const CanvasOverlay = leaflet.ImageOverlay.extend({
          _initImage(this: { _image: HTMLCanvasElement; _zoomAnimated?: boolean }) {
            this._image = canvas;
            canvas.classList.add("leaflet-image-layer");
            if (this._zoomAnimated) canvas.classList.add("leaflet-zoom-animated");
            canvas.style.pointerEvents = "none";
            canvas.setAttribute("aria-hidden", "true");
          },
        }) as typeof ImageOverlay;
        const overlay = new CanvasOverlay("", bounds, { pane: "wx-zoom-weather", opacity: 0 });
        overlay.addTo(map);
        this.clearZoomSnapshot("refreshed-coverage");
        this.zoomSnapshot = { overlay, canvas, makeBounds: leaflet.latLngBounds, tiles, time, visibleSince: null };
      } catch {
        // Unsupported or unreadable raster: use the existing source fallback.
      }
    };
    map.on("zoomstart", this.zoomStartListener);
    map.on("movestart", onMoveStart);
    map.on("move", onMove);
    map.on("moveend", onMoveEnd);
    this.moveStartListener = onMoveStart;
    this.moveListener = onMove;
    this.moveEndListener = onMoveEnd;
    this.adapter = addLeafletProtocolSupport(L as never) as unknown as Adapter;
    this.protocolSettings = modelSettings(() => readBounds);
    this.protocolSettings.maxStatesWithData =
      this.compactSpatialTiles && this.spatialBudget.rasterSize <= 512 ? 4 : 6;
    this.adapter.addProtocol("om", this.viewportRenderer?.handler ?? omProtocol, this.protocolSettings);
    this.lastError = null;
    this.pinnedRun = null;
    // Reuse a recent real-source metadata request prepared during Home idle.
    // An individual map disposal only ignores its result; the one shared
    // request has a strict internal timeout and short TTL. Model variables,
    // pinned run and freshness are still validated below for every attach.
    const loadMetadata = () => {
      this.metadataRetryAt = Infinity;
      this.ready = readSpatialMetadata()
        .then((json: { reference_time?: string; valid_times?: string[]; variables?: string[] }) => {
          if (metadataAbort.signal.aborted || this.map !== map) return;
          this.metadataReadyMs = performance.now() - this.attachedAt;
          // Do not launch a partly available spatial frame: it would suppress
          // the global snowfall field even if the ECMWF snow file is absent.
          if (!modelVariablesReady(json.variables)) {
            this.lastError = "ECMWF model missing one or more cloud/rain/snow variables";
            console.warn("MyWeather: ECMWF spatial layer unavailable; retaining global rain/snow fallback");
            this.times = [];
            this.metadataRetryAt = Date.now() + 15_000;
            return;
          }
          // Resolve one immutable run for the entire time animation.
          // The Capture API resolves latest.json separately per layer/tile and
          // can change runs mid-playback after its 60-second metadata TTL.
          // Keep identical run and valid time across clouds, rain and snow.
          this.lastError = null;
          this.pinnedRun = pinSpatialRun(json);
          this.times = this.pinnedRun
            ? [...this.pinnedRun.validTimes]
            : (json.valid_times ?? []).map((t) => Date.parse(t)).filter(Number.isFinite).sort((a, b) => a - b);
        })
        .catch((error: unknown) => {
          if (metadataAbort.signal.aborted || this.map !== map) return;
          this.lastError = String(error instanceof Error ? error.message : error).slice(0, 160);
          console.warn("MyWeather: spatial metadata fetch failed", this.lastError);
          this.times = [];
          this.metadataRetryAt = Date.now() + 15_000;
        });
    };
    this.retrySpatialMetadata = loadMetadata;
    loadMetadata();
  }

  whenReady(): Promise<number> {
    return this.ready.then(() => this.times.length);
  }

  /** Whether a complete ECMWF spatial image currently covers the rain map.
   * The separate Open-Meteo regional fallback does not need to fetch while
   * this is true; the already loaded fallback grid remains intact. */
  isSpatialVisible(): boolean {
    return this.visible && this.spatialBudget.allow && this.spatialVisible;
  }

  private currentSpatialBudget(): SpatialViewportDecision {
    if (!this.map) return { allow: false, reason: "invalid", rasterSize: 256 };
    const b = this.map.getBounds();
    return decideSpatialViewport({
      zoom: this.map.getZoom(), west: b.getWest(), east: b.getEast(),
      south: b.getSouth(), north: b.getNorth(),
    });
  }

  private refreshSpatialBudget(): boolean {
    const next = this.currentSpatialBudget();
    const previous = this.spatialBudget;
    this.spatialBudget = next;
    // A broad world view uses four cached data states (three live variables
    // and one lookahead) instead of holding six 26MiB buffers on mobile.
    if (this.protocolSettings) {
      this.protocolSettings.maxStatesWithData =
        this.compactSpatialTiles && next.rasterSize <= 512 ? 4 : 6;
    }
    const sampleChanged = this.compactSpatialTiles && previous.rasterSize !== next.rasterSize;
    // Source grid transition at the world/regional threshold must remount:
    // tileSize and zoomOffset are fixed when Leaflet creates its layer.
    const worldChanged = this.compactSpatialTiles &&
      (previous.reason === "world-scale") !== (next.reason === "world-scale");
    if (next.allow === previous.allow && !sampleChanged && !worldChanged) return false;
    // Retire in-flight model hours only when the sampling level changes
    // or the viewport is invalid. Never disable ECMWF just for zoom <=5.
    this.clear();
    this.viewportRenderer?.retireViewport();
    this.failedUntil.clear();
    this.orderKey = "";
    this.lastDisplayedStep = null;
    this.holdingPreviousFrame = false;
    this.spatialVisible = false;
    this.fallbackForMissingHour = false;
    this.refreshBase = null;
    this.refreshSince = 0;
    this.lastScheduledAt = 0;
    return true;
  }

  /** Playback safety gate for the rain/snow map only. Frame decoding is
   * bounded; hold playback at a temporal boundary until ECMWF can show it.
   * Never freeze playback permanently when the upstream request is in cooldown. */
  canAdvanceTo(ms: number): boolean {
    if (!this.visible || !this.times.length || !this.spatialBudget.allow) return true;
    const { i, f } = this.bracket(ms);
    if (this.viewportMoving || Date.now() < this.viewportSettleUntil) {
      // During a gesture, only already-rendered ECMWF pixels can move the
      // clock. Recheck the live viewport, since Leaflet's ready flag can
      // still describe the viewport before the pan or zoom.
      const steps = f > 0 ? [i, i + 1] : [i];
      return steps.every(step => {
        const frame = this.frames.get(step);
        return frame?.ready && !frame.viewportHeld &&
          frame.coverageZoom === this.map?.getZoom() &&
          frame.tileGates.every(gate => gate.pending === 0) &&
          frame.coverageSnapshot?.().every(layer => layer.complete);
      });
    }
    const ready = new Set<number>();
    for (const [step, frame] of this.frames) if (frame.ready && !frame.viewportHeld) ready.add(step);
    // Prior georeferenced source pixels remain visible during a nearby pan,
    // but must NOT authorize advancing into an unrendered forecast hour.
    if (this.frames.get(i)?.viewportHeld ||
        (f > 0 && this.frames.get(i + 1)?.viewportHeld)) return false;
    const blocked = new Set<number>();
    for (const [step, until] of this.failedUntil) if (until > Date.now()) blocked.add(step);
    return canAdvanceSpatialTime(i, ready, blocked, this.loading, this.sourceBackedFallback, f > 0 ? this.base : null);
  }

  recordViewportCoverage(fallbackReady: boolean) {
    const transition = this.viewportTransition;
    if (!this.visible || this.viewportMoving || !transition ||
        transition.zoom !== this.map?.getZoom() || transition.firstCoverageMs !== null) return;
    if (this.spatialVisible || this.hasZoomSnapshot() || fallbackReady) {
      transition.firstCoverageMs = Math.round(performance.now() - transition.startedAt);
    }
  }

  setSourceBackedFallback(available: boolean) {
    if (this.sourceBackedFallback === available) return;
    this.sourceBackedFallback = available;
    if (this.visible && this.spatialBudget.allow) this.applyOpacity();
  }

  /** A deliberately hidden, read-only map diagnostic for comparing independent
   * weather fields without changing wind/temperature or map preferences. */
  setDiagnosticMode(mode: WeatherDiagnosticMode) {
    if (this.diagnosticMode === mode) return;
    this.clearZoomSnapshot();
    this.diagnosticMode = mode;
    // Reapply each tile's visibility even if the frame opacity itself did
    // not change, so diagnostic isolation takes effect immediately.
    for (const frame of this.frames.values()) {
      if (!frame.ready) continue;
      frame.layers.forEach((layer, idx) => {
        const allowed = mode === "all" || (mode === "cloud" && idx === 0) ||
          (mode === "rain" && idx === 1) || (mode === "snow" && idx === 2);
        layer.setOpacity?.(allowed ? Math.max(0, frame.opacity) : 0);
      });
    }
    this.applyOpacity();
  }

  /** Cheap source-time audit for the existing weather-clock label. A visible
   * held/stale ECMWF raster must not be labelled as a different forecast hour.
   * Normal temporal blending, wind, temperature, and fallback are untouched. */
  getMapClock(timelineMs:number):MapForecastClock {
    if (this.visible && !this.spatialVisible && this.zoomSnapshot && this.hasZoomSnapshot()) {
      return mapForecastClock(timelineMs, [this.zoomSnapshot.time], true);
    }
    if (!this.visible || !this.spatialVisible) return mapForecastClock(timelineMs,[]);
    const visibleTimes = [...this.frames.entries()]
      .filter(([step, frame]) => frame.ready && frame.opacity > 0.01 &&
        Number.isFinite(this.times[step]))
      .map(([step]) => this.times[step]!);
    return mapForecastClock(timelineMs,visibleTimes,this.holdingPreviousFrame);
  }

  diagnostics(): WeatherModelDiagnostics {
    // Report the frame actually dominating the display, not merely the hour
    // being requested. The requested frame may still be pending/loading.
    const contributors = [...this.frames.entries()]
      .filter(([step, frame]) => frame.ready && frame.opacity > 0.01 && this.times[step] != null)
      .sort((a, b) => b[1].opacity - a[1].opacity);
    const displayed = contributors[0]?.[0] ?? null;
    const frame = this.frames.get(this.base) ?? this.frames.get(this.base + 1);
    const now = Date.now();
    const loadingFrames = [...this.loading].sort((a, b) => a - b);
    const layerTimings = (item: typeof frame) =>
      Array.from({ length: SPATIAL_LAYER_COUNT }, (_, index) =>
        spatialLayerTiming(now, item?.layerStartedAt[index] ?? 0,
          item?.layerFirstTileAt[index] ?? 0, item?.layerLastTileAt[index] ?? 0,
          item?.layerFinishedAt[index] ?? 0));
    return {
      mode: this.diagnosticMode,
      source: this.spatialVisible ? "spatial" : "fallback",
      spatialViewportPolicy: this.spatialBudget,
      frame: this.base,
      requestedFrame: this.base,
      displayedFrame: this.spatialVisible ? displayed : null,
      requestedValidTime: this.times[this.base] != null ? new Date(this.times[this.base]).toISOString() : null,
      displayedValidTime: this.spatialVisible && displayed !== null && this.times[displayed] != null
        ? new Date(this.times[displayed]).toISOString() : null,
      compositedFrames: this.spatialVisible
        ? contributors.map(([step, item]) => ({
            frame: step, validTime: new Date(this.times[step]!).toISOString(),
            opacity: Number(item.opacity.toFixed(3)),
          })) : [],
      // A user trace showed requested 17Z almost invisible while 18Z was
      // 100% visible. Audit the DOM tiles of the ACTUALLY displayed frame,
      // not stale/transparent requested-hour tiles.
      compositedViewportCoverage: this.spatialVisible
        ? contributors.map(([step, item]) => ({
            frame: step, validTime: new Date(this.times[step]!).toISOString(),
            opacity: item.opacity,
            coverage: item.coverageSnapshot?.() ?? [],
          })) : [],
      blendFraction: Number(this.blend.toFixed(3)),
      holdingPreviousFrame: this.holdingPreviousFrame,
      lastZoomTransition: this.lastZoomTransition,
      zoomSnapshot: {
        visible: this.hasZoomSnapshot(),
        overlaps: this.hasRetainedPixels(),
        validTime: this.zoomSnapshot ? new Date(this.zoomSnapshot.time).toISOString() : null,
        visibleMs: this.zoomSnapshot?.visibleSince == null ? 0 :
          Math.round(performance.now() - this.zoomSnapshot.visibleSince),
      },
      viewportHeld: frame?.viewportHeld ?? false,
      viewportHoldActivations: this.viewportHoldActivations,
      sameZoomPanPreserved: this.sameZoomPanPreserved,
      loaded: frame?.loaded.slice() ?? [false, false, false],
      tileCounts: frame?.tileCounts.slice() ?? [0, 0, 0],
      currentTileCoverage: frame?.coverageSnapshot?.(),
      stagedTileCount: frame?.tileGates.reduce((total, gate) => total + gate.pending, 0),
      errors: frame?.errorCounts.slice() ?? [0, 0, 0],
      // During a completed 12→13 UTC crossfade the requested base (12) may
      // be transparent while frame 13 is fully visible. Do not report zero.
      visibleOpacity: this.spatialVisible
        ? Math.min(1,contributors.reduce((sum,[,item])=>sum+Math.max(0,item.opacity),0)) : 0,
      requestedFrameOpacity: frame?.opacity ?? 0,
      metadataAvailable: this.times.length > 0,
      modelRunPinned: this.pinnedRun !== null,
      modelRunReferenceTime: this.pinnedRun ? new Date(this.pinnedRun.referenceTime).toISOString() : null,
      error: this.lastError,
      cacheHits: spatialCacheHits,
      nativeReads: spatialNativeReads,
      sharedRangeReads: spatialRangeFlights.joined,
      activeSharedRanges: spatialRangeFlights.active,
      activeFileProbes: spatialLengthFlights.active,
      sharedFileProbes: spatialLengthFlights.joined,
      cacheEligible: spatialCacheEligible,
      cacheStored: spatialCacheStored,
      cacheRejected: spatialCacheRejected,
      canceledRangesRecovered: spatialCanceledRangesRecovered,
      viewportRenderer: this.viewportRenderer?.snapshot() ?? {
        mode: "legacy", workerTiles: 0, fallbackTiles: 0, datasetCopies: 0,
        datasetReuses: 0, datasetReadJoins: 0, datasetEvictions: 0, workerSlots: 0, capturedReadRecoveries: 0,
        queued: 0, peakWaiting: 0, reasons: {
          missingData: 0, oversizedData: 0, admissionSaturated: 0,
          admissionDeadline: 0, workerFailure: 0, other: 0,
        }, readP50Ms: null, readP95Ms: null, workerQueueP95Ms: null,
        renderP50Ms: null, renderP95Ms: null,
      },
      performance: spatialPerformance.snapshot(
        globalThis.crossOriginIsolated === true,
        (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory?.usedJSHeapSize ?? null,
      ),
      rateLimitedResponses: spatialRateLimit.incidents,
      rateLimitRemainingMs: spatialRateLimit.remainingMs(),
      viewportTransition: this.viewportTransition ? {
        zoom: this.viewportTransition.zoom,
        firstCoverageMs: this.viewportTransition.firstCoverageMs,
        firstCompleteMs: this.viewportTransition.firstCompleteMs,
      } : null,
      successorPreparation: { started: this.preparedSuccessorStarts, completed: this.preparedSuccessorCompletions },
      startupMs: {
        metadata: this.metadataReadyMs,
        firstCloudReady: this.firstCloudReadyMs,
        firstCompleteReady: this.firstCompleteReadyMs,
      },
      layerTimings: layerTimings(frame),
      loadingFrames,
      loadingFrameTimings: loadingFrames.map(step => ({
        frame: step,
        validTime: this.times[step] == null ? null : new Date(this.times[step]!).toISOString(),
        layers: layerTimings(this.frames.get(step)),
      })),
    };
  }

  /** Priority changes only; never remount completed frames on play/pause. */
  setPlaybackActive(on: boolean) {
    if (this.playbackActive === on) return;
    this.playbackActive = on;
    if (on && this.visible && this.times.length) this.pump();
  }

  setVisible(on: boolean) {
    if (this.visible === on) return;
    this.visible = on;
    this.idlePrimeBase = null;
    if (on && !this.spatialBudget.allow) this.onMiss?.();
    if (!on) {
      currentSpatialReadFile = null;
      this.clearZoomSnapshot();
      this.seq += 1;
      this.failedUntil.clear();
      this.loading.clear();
      this.orderKey = "";
      this.spatialVisible = false;
      this.lastDisplayedStep = null;
      this.holdingPreviousFrame = false;
      this.refreshBase = null;
      this.refreshSince = 0;
      this.viewportMoving = false;
      this.viewportHoldUntil = 0;
      if (this.viewportSettleTimer !== null) window.clearTimeout(this.viewportSettleTimer);
      this.viewportSettleTimer = null;
      this.viewportSettleUntil = 0;
      this.playbackActive = false;
      this.lastScheduledAt = 0;
      this.fallbackForMissingHour = false;
      this.clear();
      this.viewportRenderer?.clear();
    }
  }

  sync(ms: number, allowIdlePlaybackPrime = false) {
    this.allowIdlePlaybackPrime = allowIdlePlaybackPrime;
    if (!this.visible || !this.spatialBudget.allow) return;
    // Forecast tile management does not need to run at the 60fps WebGL cadence.
    const now = performance.now();
    if (now - this.lastSyncAt < 50) return;
    this.lastSyncAt = now;
    installSpatialFetch();
    if (Date.now() >= this.metadataRetryAt) this.retrySpatialMetadata?.();
    if (!this.times.length) return;
    void this.ready.then(() => {
      if (!this.visible || !this.adapter || !this.map || !this.times.length) return;
      const { i, f } = this.bracket(ms);
      const hourChanged = i !== this.base;
      this.base = i;
      this.blend = f;
      // The animation blend continues at 20Hz, but planning/canceling work
      // cannot become a hot loop while tiles decode or the slider is held.
      // Poll every 500ms so the bounded viewport priority deadline and
      // failed-provider cooldown are still observed.
      if (shouldReplanSpatialFrame(hourChanged, now, this.lastScheduledAt)) {
        this.lastScheduledAt = now;
        this.pump();
      }
      this.applyOpacity();
    });
  }

  /** الساعتان المحيطان بالزمن، ليمزج بينهما بدل القفزة. */
  private bracket(ms: number): { i: number; f: number } {
    const times = this.times;
    const n = times.length;
    if (n <= 1 || ms <= (times[0] ?? 0)) return { i: 0, f: 0 };
    const last = n - 1;
    if (ms >= (times[last] ?? 0)) return { i: last, f: 0 };
    let i = 0;
    while (i < last - 1 && ms >= (times[i + 1] ?? 0)) i += 1;
    const a = times[i] ?? ms;
    const b = times[i + 1] ?? a + 1;
    const t = Math.min(1, Math.max(0, (ms - a) / Math.max(1, b - a)));
    return { i, f: t * t * (3 - 2 * t) };
  }

  private pump() {
    if (!this.visible || !this.spatialBudget.allow || !this.adapter || !this.map ||
        spatialRateLimit.remainingMs() > 0 || this.viewportMoving || Date.now() < this.viewportSettleUntil) return;
    // A verified nearby viewport is already refilling from source. While its
    // old genuine pixels remain visible, do not compete for the WebView's
    // three expensive decode slots with speculative next-hour imagery.
    // The bounded hold expires; completion or the watchdog resumes planning.
    currentSpatialReadFile = this.pinnedRun && this.times[this.base] != null
      ? pinnedSpatialTileUrl(this.pinnedRun, "precipitation", this.base).slice(5).split("?")[0] ?? null
      : null;
    const held = this.frames.get(this.base);
    if (held?.viewportHeld && (!this.playbackActive ||
        Date.now() - held.viewportHoldStartedAt < 900)) return;
    const ready = new Set<number>();
    for (const [step, frame] of this.frames) if (frame.ready) ready.add(step);
    const blocked = new Set<number>();
    for (const [step, until] of this.failedUntil) if (until > Date.now()) blocked.add(step);
    // Favor the visible tile queues before speculative forecast hours; do
    // not restart this clock for every tile 'loading' event. The bounded
    // grace still lets playback prepare the next hour on slow connections.
    const current = this.frames.get(this.base);
    const now = Date.now();
    const viewportRefreshing = !!current?.ready && (
      this.viewportMoving || now < this.viewportHoldUntil ||
      current.loaded.some((complete) => !complete)
    );
    if (!viewportRefreshing) {
      this.refreshBase = null;
      this.refreshSince = 0;
    } else if (this.refreshBase !== this.base || !this.refreshSince) {
      this.refreshBase = this.base;
      this.refreshSince = now;
    }
    const refreshAge = viewportRefreshing ? now - this.refreshSince : 0;
    const currentCovered = !!current?.ready && !current.viewportHeld &&
      !this.loading.has(this.base) && current.loaded.every(Boolean) &&
      current.coverageSnapshot?.().every(layer => layer.complete) === true;
    // Once real coverage for this viewport is complete and gestures have
    // settled, the immediate successor can fill all three hidden layers.
    // Retained imagery never qualifies as completed viewport work.
    const certifiedSuccessorWindow = currentCovered && !viewportRefreshing &&
      (!this.viewportTransition || performance.now() - this.viewportTransition.startedAt >= 260);
    // Give the first Play tap a head start using the same decoder budget.
    // Start once per visible session, only after all present layers finish
    // and the viewport has remained idle. A seek still cancels this work.
    const primeFirstPlaybackHour = !this.playbackActive && this.allowIdlePlaybackPrime &&
      this.blend === 0 && (this.idlePrimeBase === this.base
        ? this.loading.has(this.base + 1)
        : this.idlePrimeBase === null && certifiedSuccessorWindow && !!current);
    // On compact Android views, start the second lookahead during the blend
    // rather than at the hour boundary. Only one incomplete hour can load.
    // Keep an already-started lookahead if the playhead's fraction falls.
    const deferSecondLookahead = this.compactSpatialTiles && this.blend < 0.25 &&
      !this.loading.has(this.base + 2);
    // Playback cannot consume a decoded successor while its base is missing.
    // Rebuild the base promptly at a bounded sampling size, then use the
    // same budget for its successor while this zoom handoff is recovering.
    const recoveringViewport = this.zoomSnapshot !== null ||
      (this.viewportTransition !== null && performance.now() - this.viewportTransition.startedAt < 4000);
    const plan = planSpatialRequests(
      this.base, this.times.length, ready, this.loading, blocked, viewportRefreshing, refreshAge, this.playbackActive, this.viewportMoving, deferSecondLookahead,
      now < this.speculationResumeAt && this.blend < 0.65, primeFirstPlaybackHour, certifiedSuccessorWindow,
    );

    // Cancel obsolete decoding before scheduling the most relevant forecast.
    // A stale request must not occupy the bandwidth while the slider moves.
    for (const step of plan.cancel) this.discardFrame(step);
    this.dropFar(this.base);
    if (plan.start !== null && !this.frames.has(plan.start) && !this.loading.has(plan.start)) {
      if (plan.start > this.base && !certifiedSuccessorWindow) return;
      if (primeFirstPlaybackHour && plan.start === this.base + 1) this.idlePrimeBase = this.base;
      this.failedUntil.delete(plan.start);
      this.mount(plan.start, this.compactSpatialTiles &&
        (this.firstCompleteReadyMs === null || recoveringViewport), plan.start === this.base + 1);
    }
  }

  private discardFrame(step: number) {
    const timer = this.pendingTimers.get(step);
    if (timer !== undefined) window.clearTimeout(timer);
    this.pendingTimers.delete(step);
    const frame = this.frames.get(step);
    if (frame?.snowStartTimer !== undefined) window.clearTimeout(frame.snowStartTimer);
    if (frame?.revealTimer !== undefined) window.clearTimeout(frame.revealTimer);
    frame?.tileGates.forEach((gate) => gate.release());
    if (frame) {
      frame.invalidateZoom = undefined;
      frame.revalidateCurrentTiles = undefined;
    }
    this.frames.delete(step);
    this.loading.delete(step);
    // Removed Leaflet layers abort outstanding tile tasks. Their asynchronous
    // callbacks are ignored because their frame is no longer in the map.
    frame?.layers.forEach((layer) => layer.remove());
  }

  private dropFar(i: number) {
    // Two-hour lookahead is prepared one at a time, and retained until used.
    // At most three adjacent spatial hours plus the last fading frame remain.
    const keep = new Set([i, i + 1, i + 2]);
    if (this.lastDisplayedStep != null) keep.add(this.lastDisplayedStep);
    for (const [step, frame] of this.frames) {
      if (keep.has(step) || this.loading.has(step)) continue;
      if (frame.ready && frame.opacity > 0.04) continue;
      this.discardFrame(step);
    }
  }

  private newestReady(): number {
    let best = -1;
    for (const [step, frame] of this.frames) if (frame.ready && step > best) best = step;
    return best;
  }

  private anyReady(): boolean {
    for (const frame of this.frames.values()) if (frame.ready) return true;
    return false;
  }

  private mount(step: number, quickCoverage = false, preparedSuccessor = false) {
    const adapter = this.adapter;
    const map = this.map;
    if (!adapter || !map) return;
    const token = ++this.seq;
    this.loading.add(step);
    if (preparedSuccessor) this.preparedSuccessorStarts++;
    // Model tiles are expensive to decode: keep the current frame stable while
    // dragging/pinching, then fetch the new viewport once interaction settles.
    // Use coherent ECMWF model fields for actual cloud shape, precipitation
    // and snowfall instead of inflating low-resolution point forecasts.
    // Keep already-loaded tiles during gestures; load new coverage after idle.
    const physicalSize = spatialPhysicalTileSize(this.compactSpatialTiles, map.getZoom());
    const cloudOpts = spatialTileOptions("wx-clouds", physicalSize);
    const rainOpts = spatialTileOptions("wx-model", physicalSize);
    const renderUrl = (variable: string) => {
      const url = tileUrl(variable, step, this.pinnedRun);
      // The upstream Leaflet adapter draws an ImageBitmap of ANY size into
      // its original 1024px canvas via drawImage(bitmap,0,0,tileSize,tileSize).
      // Fewer samples per world-scale tile preserve genuine ECMWF data and
      // original map geography while reducing CPU render work by 4x–16x.
      const rasterSize = quickCoverage ? Math.min(512, this.spatialBudget.rasterSize) : this.spatialBudget.rasterSize;
      return quickCoverage || this.compactSpatialTiles ? `${url}&tile_size=${rasterSize}` : url;
    };
    const made = [
      adapter.createTileLayer(renderUrl("cloud_cover"), cloudOpts),
      adapter.createTileLayer(renderUrl("precipitation"), rainOpts),
      adapter.createTileLayer(renderUrl("snowfall_water_equivalent"), rainOpts),
    ] as AnyLayer[];
    // A full-screen current-tile proof must count EVERY expected grid cell,
    // including those Leaflet has not instantiated on a long global pan.
    // Tile coordinates are in the map pixel zoom, not DOM layout pixels.
    const viewportOf = (layer: AnyLayer) => {
      const bounds = map.getPixelBounds();
      const tileSize = layer.getTileSize?.();
      return {
        minX: bounds.min?.x ?? NaN, maxX: bounds.max?.x ?? NaN,
        minY: bounds.min?.y ?? NaN, maxY: bounds.max?.y ?? NaN,
        tileWidth: tileSize?.x ?? NaN, tileHeight: tileSize?.y ?? NaN,
      };
    };
    // DOM canvases that actually emitted a tileload in THIS model hour.
    // Leaflet can retain/reuse them after a pan without another tileload.
    const certifiedTiles = Array.from({ length: SPATIAL_LAYER_COUNT },
      () => new WeakSet<object>());
    const frame = {
      layers: made, token, opacity: -1, ready: false, coverageZoom: null as number | null, requestedZoom: map.getZoom(),
      invalidateZoom: undefined as ((zoom: number, force?: boolean) => void) | undefined,
      revalidateCurrentTiles: undefined as (() => void) | undefined,
      previewReady: false, previewMask: 0, previewOpacityKey: "",
      isCertifiedTile: (index: number, tile: object) => certifiedTiles[index]!.has(tile),
      coverageSnapshot: () => made.map((layer, index) =>
        currentLeafletCoverage(layer, map.getZoom(), certifiedTiles[index]!, viewportOf(layer))),
      loaded: Array<boolean>(SPATIAL_LAYER_COUNT).fill(false),
      errored: new Set<number>(),
      tileCounts: Array<number>(SPATIAL_LAYER_COUNT).fill(0),
      errorCounts: Array<number>(SPATIAL_LAYER_COUNT).fill(0),
      layerStartedAt: Array<number>(SPATIAL_LAYER_COUNT).fill(0),
      layerFirstTileAt: Array<number>(SPATIAL_LAYER_COUNT).fill(0),
      layerLastTileAt: Array<number>(SPATIAL_LAYER_COUNT).fill(0),
      layerFinishedAt: Array<number>(SPATIAL_LAYER_COUNT).fill(0),
      snowStartTimer: undefined as number | undefined,
      tileGates: Array.from({ length: SPATIAL_LAYER_COUNT }, () => new SpatialTileReveal()),
      renderGeneration: new SpatialRenderGeneration(),
      layerGeneration: Array<number>(SPATIAL_LAYER_COUNT).fill(0),
      revealTimer: undefined as number | undefined,
      lastCertifiedView: null as SpatialRasterView | null,
      viewportHoldStartedAt: 0,
      viewportHeld: false,
    };
    this.frames.set(step, frame);
    if (!this.anyReady()) this.onMiss?.();
    let errors = 0;
    let startedAt = Date.now();
    let lastProgressAt = startedAt;
    const alive = () => this.frames.get(step)?.token === token;
    const refresh = () => {
      if (!alive()) return;
      // A 'load' event without any tile delivery cannot prove that the
      // corresponding weather field is present in the current viewport.
      // Preserve the last fully rendered spatial frame while Leaflet refreshes
      // the visible viewport; do not expose the low-resolution global fallback
      // every time a cloud/rain/snow tile queue enters "loading".
      // All three Leaflet grids must actually cover the CURRENT map, not
      // merely have completed a previous region. This rejects a half-filled
      // cloud/rain/snow frame before it can replace the genuine fallback.
      const coverage = frame.coverageSnapshot();
      // A certified Leaflet tile may still be held by the independent
      // three-layer reveal barrier. Never mark a frame ready until every
      // CURRENT image has actual pixels and no tile remains CSS-hidden.
      const coverageCertified = coverage.every(item => item.complete) &&
        frame.tileGates.every(gate => gate.pending === 0);
      if (coverageCertified && step === this.base && this.viewportTransition &&
          !this.viewportMoving && this.viewportTransition.zoom === map.getZoom()) {
        this.viewportTransition.firstCompleteMs ??= Math.round(performance.now() - this.viewportTransition.startedAt);
      }
      const ready = spatialFrameReadyDuringRefresh(
        frame.ready, frame.loaded, frame.errored, frame.tileCounts, coverageCertified);
      // If previously certified source tiles still cover >=78% of a nearby
      // same-zoom viewport, keep their REAL mapped pixels visible for a
      // strictly bounded time. New tiles remain staged until all variables
      // finish. Never treat this hold as proof of new-viewport completion.
      if (!ready && frame.ready && step === this.base && frame.errored.size === 0 &&
          // Do not keep an opacity-1 overlay when Leaflet has already
          // disposed every genuine on-screen tile. Each of the three
          // independent source layers must still contribute a real tile.
          canVisuallyHoldSpatialTiles(coverage) &&
          canHoldCertifiedSpatialViewport(frame.lastCertifiedView, rasterView(),
            frame.opacity, frame.viewportHoldStartedAt, Date.now())) {
        if (!frame.viewportHeld) this.viewportHoldActivations++;
        frame.viewportHeld = true;
        return;
      }
      frame.viewportHeld = false;
      // Keep current genuine fallback until all three ECMWF layers finish,
      // rather than visibly replacing them in three separate passes.
      const preview = !this.compactSpatialTiles &&
        spatialCloudPreviewReady(frame.previewReady, frame.loaded, frame.errored, frame.tileCounts);
      const previewMask = frame.loaded.reduce((mask, complete, index) =>
        complete && frame.tileCounts[index]! > 0 && !frame.errored.has(index)
          ? mask | (1 << index) : mask, 0);
      const previewChanged = frame.previewReady !== preview || frame.previewMask !== previewMask;
      frame.previewReady = preview;
      frame.previewMask = previewMask;
      // Measure when the cloud field really finishes, not when policy allows
      // the cloud-only preview to be shown. This keeps mobile QA timings
      // comparable after the synchronized three-layer display change.
      if (step === this.base && this.firstCloudReadyMs === null &&
          frame.loaded[0] && frame.tileCounts[0]! > 0 && !frame.errored.has(0)) {
        this.firstCloudReadyMs = performance.now() - this.attachedAt;
      }
      // A completed successful reload clears stale timeout errors, even when
      // the previous frame already remained visible during the refresh.
      if (frame.loaded.every(Boolean) && frame.errored.size === 0 && frame.tileCounts.every((n) => n > 0)) {
        this.lastError = null;
      }
      if (ready === frame.ready) {
        // On a successful viewport refresh the existing frame stays visible;
        // resume prefetch once all queues finish, without hiding its imagery.
        if (ready && frame.loaded.every(Boolean)) {
          frame.lastCertifiedView = rasterView();
          frame.viewportHoldStartedAt = 0;
          this.pump();
        }
        // First real cloud tiles can paint immediately while rain/snow finish.
        // Avoid repainting on every individual tileload event.
        if (previewChanged && step === this.base) this.applyOpacity();
        return;
      }
      // Cloud preview may already have opacity=1. Force a single repaint
      // when the final rain/snow layer completes, otherwise the interpolation
      // early-exit would leave that newly finished layer at opacity=0.
      if (ready && !frame.ready && frame.opacity > 0.98) frame.opacity = 0.975;
      if (!ready && frame.ready && step === this.lastDisplayedStep) {
        // Capture before the live tile layers are dimmed or detached.
        this.zoomStartListener?.();
        this.showRetainedPixels();
      }
      frame.ready = ready;
      this.orderKey = "";
      if (ready) {
        if (preparedSuccessor && step === this.base + 1) this.preparedSuccessorCompletions++;
        frame.lastCertifiedView = rasterView();
        frame.viewportHoldStartedAt = 0;
        frame.coverageZoom = map.getZoom();
        frame.requestedZoom = map.getZoom();
        if (step === this.base && this.firstCompleteReadyMs === null) {
          this.firstCompleteReadyMs = performance.now() - this.attachedAt;
        }
        this.loading.delete(step);
        this.failedUntil.delete(step);
        this.lastError = null;
        const timer = this.pendingTimers.get(step);
        if (timer !== undefined) window.clearTimeout(timer);
        this.pendingTimers.delete(step);
        // Start preloading the adjacent forecast as soon as the requested
        // frame finishes, rather than waiting for another gesture.
        this.pump();
      }
      if (!ready && !preview) {
        frame.opacity = 0;
        for (const layer of made) layer.setOpacity?.(0);
      }
      this.applyOpacity();
    };
    const giveUp = () => {
      if (!alive() || frame.ready) return;
      // Failed frames are retryable: avoid a permanent weather outage after
      // one transient fetch error or a quick network switch.
      this.failedUntil.set(step, Date.now() + 15_000);
      this.lastError = frame.errored.size ? "ECMWF tile request failed" : "ECMWF tile readiness timeout";
      if (frame.errored.size) {
        console.warn("MyWeather: incomplete ECMWF spatial frame; retrying", { frame: step, errors: frame.errored.size });
      }
      this.discardFrame(step);
      // Recompute spatialVisible after discarding even a partial cloud
      // preview. A stale true value suppressed fallback recovery after
      // a provider timeout while no complete forecast frame existed.
      this.applyOpacity();
      this.pump();
    };
    // A spatial frame may require dozens of range reads. Continue while real
    // tiles arrive, but terminate after a prolonged idle or bounded total time.
    const checkProgress = () => {
      const previousTick = this.pendingTimers.get(step);
      if (previousTick !== undefined) window.clearTimeout(previousTick);
      this.pendingTimers.delete(step);
      if (!alive()) return;
      // Revalidate current pixel bounds, not just a previous viewport's
      // success. An already-ready frame can enter a new pan without a
      // fresh tileload callback when Leaflet reuses existing DOM canvases.
      if (frame.ready) {
        refresh();
        if (frame.ready && !frame.viewportHeld) return;
      }
      // Leaflet may finish its active tile queue while a moveend has
      // invalidated the former generation's load callback. Recover only
      // when real tiles for THIS layer were delivered and GridLayer reports
      // no pending tile requests. Never fabricate an ECMWF completion.
      let recovered = false;
      for (const [index, layer] of made.entries()) {
        if (frame.loaded[index] && frame.tileCounts[index]! > 0) continue;
        if (frame.errored.has(index) || layer.isLoading?.() !== false) continue;
        // Detect genuinely reusable current-viewport canvases. A Leaflet
        // GridLayer can have all necessary tiles cached and emit NO new
        // tileload/load after moveend, leaving the old epoch permanently
        // false. Only previously certified DOM tiles at the CURRENT zoom
        // may satisfy the new epoch; an unrelated tile count cannot.
        const cachedCount = certifiedCurrentLeafletTiles(
          layer, map.getZoom(), certifiedTiles[index]!, viewportOf(layer));
        if (!cachedCount && frame.layerLastTileAt[index] === 0) continue;
        const token = frame.layerGeneration[index]!;
        if (!frame.renderGeneration.loaded(index, token)) continue;
        frame.tileCounts[index] = Math.max(frame.tileCounts[index]!, cachedCount);
        frame.loaded[index] = true;
        frame.layerFinishedAt[index] = Date.now();
        recovered = true;
      }
      if (recovered) {
        if (frame.renderGeneration.ready() && frame.loaded.every(Boolean)) {
          frame.tileGates.forEach((gate) => gate.release());
        }
        refresh();
      }
      if (frame.ready && !frame.viewportHeld) return;
      if (spatialFrameTimedOut(Date.now(), startedAt, lastProgressAt)) {
        giveUp();
        return;
      }
      this.pendingTimers.set(step, window.setTimeout(checkProgress, 1_500));
    };
    // Recover cached canvases promptly, not after an apparent five-second
    // blank interval. This is a metadata-only check, not an extra .om read.
    frame.revalidateCurrentTiles = checkProgress;
    this.pendingTimers.set(step, window.setTimeout(checkProgress, 1_000));
    frame.invalidateZoom = (zoom, force = false) => {
      if (!alive() || (!force && !spatialZoomNeedsNewCoverage(frame.requestedZoom, zoom))) return;
      frame.requestedZoom = zoom;
      frame.viewportHeld = false;
      frame.viewportHoldStartedAt = 0;
      frame.lastCertifiedView = null;
      // A newly zoomed viewport must not inherit a historical layer's
      // cumulative tile count. That marked a frame ready with zero new
      // delivered tiles and left broken rectangular ECMWF patches.
      frame.coverageZoom = null;
      frame.ready = false;
      frame.previewReady = false;
      frame.previewMask = 0;
      frame.previewOpacityKey = "";
      frame.opacity = 0;
      frame.loaded.fill(false);
      frame.tileCounts.fill(0);
      frame.layerFirstTileAt.fill(0);
      frame.layerLastTileAt.fill(0);
      frame.tileGates.forEach(gate => gate.release());
      const epoch = frame.renderGeneration.begin([0, 1, 2]);
      frame.layerGeneration.fill(epoch);
      for (const layer of made) layer.setOpacity?.(0);
      this.loading.add(step);
      this.orderKey = "";
      startedAt = Date.now();
      lastProgressAt = startedAt;
      const old = this.pendingTimers.get(step);
      if (old !== undefined) window.clearTimeout(old);
      this.pendingTimers.set(step, window.setTimeout(checkProgress, 5_000));
      // Existing physical image tile requests continue. No remount, duplicate
      // network request or extra worker is introduced for the zoom transition.
      this.applyOpacity();
    };
    const rasterView = (): SpatialRasterView => {
      const b = map.getBounds();
      return { west: b.getWest(), east: b.getEast(), south: b.getSouth(),
        north: b.getNorth(), zoom: map.getZoom() };
    };
    for (const [index, layer] of made.entries()) {
      const tileStart = new WeakMap<object, number>();
      const tileGate = frame.tileGates[index]!;
      let refreshBatch = false;
      let lastCompletedView: SpatialRasterView | null = null;
      layer.on("tileloadstart", (event) => {
        if (!alive() || !event?.tile) return;
        tileStart.set(event.tile, performance.now());
        // During a viewport refresh, Leaflet independently inserts rendered
        // images. Stage only new tiles until this layer's 'load', so hard
        // rectangular fragments do not appear over the previous coverage.
        if (refreshBatch) tileGate.hold(event.tile as SpatialTileNode);
      });
      layer.on("tileunload", (event) => {
        tileGate.discard(event?.tile as SpatialTileNode | undefined);
      });
      // 'tileload' reports ONE tile. 'load' reports that the complete current
      // viewport tile queue has settled. Only the latter may replace fallback.
      layer.on("loading", () => {
        if (!alive()) return;
        // Staging helps only when the old image still covers the same zoom.
        // A large move or pinch invalidates previous tile coverage; show new
        // tiles as they decode instead of hiding the screen for 8+ seconds.
        // A new loading generation supersedes the old state for this
        // particular variable, even if other variables still show old tiles.
        frame.layerGeneration[index] = frame.renderGeneration.loading(index);
        if (frame.ready && !frame.viewportHoldStartedAt) frame.viewportHoldStartedAt = Date.now();
        if (frame.revealTimer !== undefined) window.clearTimeout(frame.revealTimer);
        frame.revealTimer = undefined;
        refreshBatch = (frame.ready || frame.previewReady) &&
          canStageSpatialRefresh(lastCompletedView, rasterView());
        frame.loaded[index] = false;
        // A previously completed frame can start fetching fresh geography.
        // Re-add this model hour to "loading" so the time player cannot
        // advance and cancel it while new tiles are still in flight.
        if (!this.loading.has(step)) {
          this.loading.add(step);
          startedAt = Date.now();
          lastProgressAt = startedAt;
          const prior = this.pendingTimers.get(step);
          if (prior !== undefined) window.clearTimeout(prior);
          this.pendingTimers.set(step, window.setTimeout(checkProgress, 1_500));
        }
        frame.layerStartedAt[index] = Date.now();
        frame.layerFirstTileAt[index] = 0;
        frame.layerLastTileAt[index] = 0;
        frame.layerFinishedAt[index] = 0;
        // Keep proof of previously delivered tiles: a viewport refresh may
        // reuse cached tiles without firing tileload for each of them.
        frame.errored.delete(index);
        refresh();
      });
      layer.on("load", () => {
        if (!alive() || !frame.renderGeneration.loaded(index, frame.layerGeneration[index]!)) return;
        // Publish one generation only after every layer with new work
        // settles. A short coalescing window catches overlapping 'loading'
        // events from Leaflet's three independent raster grids.
        refreshBatch = false;
        if (frame.tileCounts[index]! > 0) lastCompletedView = rasterView();
        frame.loaded[index] = true;
        frame.layerFinishedAt[index] = Date.now();
        if (frame.renderGeneration.ready() && frame.loaded.every(Boolean)) {
          // Reveal staged genuine tiles BEFORE letting ECMWF replace the
          // fallback. The previous 85-ms deferred release could switch the
          // source while tiles were still CSS-hidden, exposing a dark block.
          if (frame.revealTimer !== undefined) window.clearTimeout(frame.revealTimer);
          frame.revealTimer = undefined;
          frame.tileGates.forEach((gate) => gate.release());
        }
        refresh();
      });
      layer.on("tileload", (event) => {
        if (!alive()) return;
        // Never gate the entire viewport again: the strict barrier caused a
        // 32.8s first-frame regression on the tested Android WebView. Soften
        // only genuine newly decoded overlay tiles on large pan/zoom updates.
        // Polish only a genuinely NEW, visible source tile after dragging
        // settles. Never re-animate a retained Leaflet canvas (which would
        // cause repeated shimmer on the same forecast pixels). The 110-ms
        // high-alpha compositor effect is safe on compact Android too.
        const newTile = event?.tile && !certifiedTiles[index]!.has(event.tile);
        softenSpatialTileArrival(event?.tile as SpatialTileNode | undefined,
          shouldPolishSpatialArrival(!!newTile, this.viewportMoving,
            frame.ready, frame.opacity, refreshBatch),
          window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
        const since = event?.tile ? tileStart.get(event.tile) : undefined;
        if (since !== undefined) {
          spatialPerformance.tile(index, performance.now() - since, true);
          tileStart.delete(event!.tile!);
        }
        frame.tileCounts[index] += 1;
        if (event?.tile) certifiedTiles[index]!.add(event.tile);
        lastProgressAt = Date.now();
        frame.layerFirstTileAt[index] ||= lastProgressAt;
        frame.layerLastTileAt[index] = lastProgressAt;
        refresh();
      });
      layer.on("tileerror", (ev) => {
        if (!alive()) return;
        spatialPerformance.tile(index, 0, false);
        const err = (ev as { error?: unknown } | undefined)?.error;
        if (err) this.lastError = String(err instanceof Error ? err.message : err).slice(0, 160);
        frame.errorCounts[index] += 1;
        frame.errored.add(index);
        // Never hold a staged raster indefinitely when any tile errors.
        if (frame.revealTimer !== undefined) window.clearTimeout(frame.revealTimer);
        frame.revealTimer = undefined;
        frame.tileGates.forEach((gate) => gate.release());
        refresh();
        errors += 1;
        if (errors >= 3) {
          const timer = this.pendingTimers.get(step);
          if (timer !== undefined) window.clearTimeout(timer);
          // An already-rendered frame must be retired on repeated errors,
          // rather than remaining indefinitely marked "ready" on a failed
          // refresh. The backoff path retries the model after 15 seconds.
          frame.ready = false;
          giveUp();
        }
      });
      // Prioritize first real cloud/rain coverage. A bounded 650-ms delay
      // in mounting snowfall avoids starting all three costly OM worker
      // decoders at once; snow is never skipped or fabricated.
      if (index < 2) layer.addTo(map);
    }
    let snowStarted = false;
    const mountSnow = () => {
      if (!alive() || snowStarted) return;
      snowStarted = true;
      if (frame.snowStartTimer !== undefined) window.clearTimeout(frame.snowStartTimer);
      frame.snowStartTimer = undefined;
      made[2]!.addTo(map);
    };
    // If cloud tiles arrive sooner, start snowfall immediately. Otherwise
    // the bounded deadline guarantees snow is requested even on a slow link.
    // Zoom-6 real-device trace: snowfall completed (2/2) while cloud and
    // precipitation were 0/2, despite intact network/source metadata.
    // Prioritize visible rain/cloud source reads. Snow is still requested
    // after either first real tile or a bounded 1.3-second deadline.
    made[0]!.on("tileload", mountSnow);
    made[1]!.on("tileload", mountSnow);
    if (preparedSuccessor) mountSnow();
    else frame.snowStartTimer = window.setTimeout(mountSnow, quickCoverage ? 250 : 1300);
  }

  /** الساعة الأقدم تخفت بينما الساعة الأحدث تظهر، فتنساب الكتل بدل القفزة. */
  private applyOpacity() {
    if (!this.spatialBudget.allow) return;
    const readySteps = new Set<number>();
    for (const [step, frame] of this.frames) if (frame.ready) readySteps.add(step);
    const cooldown = (this.failedUntil.get(this.base) ?? 0) > Date.now();
    // An actual fallback has its own time-aligned precipitation field.
    // Never hold an obsolete ECMWF hour over a new fallback forecast hour.
    // A real Open-Meteo fallback and ECMWF are separate forecast products.
    // Do not cross-fade their coarse/fine raster imagery: the overlap is seen
    // as rectangular cloud/rain patches during fast pans and time playback.
    const { fallback: fallbackForHour } =
      chooseWeatherSource(readySteps.has(this.base), this.sourceBackedFallback, this.fallbackForMissingHour);
    this.fallbackForMissingHour = fallbackForHour;
    const plan = fallbackForHour
      ? { goals: new Map<number, number>(), anchor: null, holding: false }
      : selectSpatialFramePlan(this.base, this.blend, readySteps, this.lastDisplayedStep, cooldown);
    // A first completed cloud viewport should not be held hostage by slow
    // precipitation/snowfall .om decoding. Only source-backed, fully loaded
    // individual layers are shown; partially loaded image tiles remain hidden.
    const requested = this.frames.get(this.base);
    // The original quick first-paint still matters: show only a complete
    // source-backed ECMWF CLOUD preview before any full model hour is ready.
    // While real rain/snow fallback is active, never show partial ECMWF
    // precipitation simultaneously. During playback, require full 3-layer
    // frames to avoid jumping between incompatible source products.
    // Do not expose a partial ECMWF cloud tile over an Open-Meteo
    // fallback: they are different model products and the overlap shows
    // as hard rectangular cloud patches when the viewport is moving.
    // An early ECMWF cloud preview remains possible when there is no
    // competing source-backed fallback currently on the screen.
    if (plan.goals.size === 0 && this.spatialVisible &&
        (cooldown || spatialRateLimit.remainingMs() > 0)) {
      this.zoomStartListener?.();
      this.showRetainedPixels();
    }
    const preview = !fallbackForHour && !cooldown && plan.goals.size === 0 && requested &&
      !requested.ready && requested.previewReady ? requested : null;
    this.holdingPreviousFrame = plan.holding && plan.anchor !== null && !preview;
    for (const [step, frame] of this.frames) {
      if (frame.ready || frame.opacity <= 0 || (preview === frame && step === this.base)) continue;
      frame.opacity = 0;
      frame.previewOpacityKey = "";
      for (const layer of frame.layers) layer.setOpacity?.(0);
    }
    if (preview) {
      preview.opacity = 1;
      // Leaflet.setOpacity() traverses tile elements. Do it only when a
      // particular source finishes or diagnostic mode changes, NOT at 20Hz.
      const opacityKey = `${this.diagnosticMode}:${preview.previewMask}:${preview.previewReady}:${fallbackForHour}`;
      if (preview.previewOpacityKey !== opacityKey) {
        preview.previewOpacityKey = opacityKey;
        preview.layers.forEach((layer, idx) => {
        // Leaflet keeps its prior cloud images in the DOM while refreshing a
        // moved viewport. Do not hide that proven image on a new loading event.
        const complete = preview.tileCounts[idx]! > 0 && !preview.errored.has(idx) &&
          (preview.loaded[idx] || (idx === 0 && preview.previewReady));
        const mode = this.diagnosticMode;
        const allowed = mode === "all" || (mode === "cloud" && idx === 0) ||
          (mode === "rain" && idx === 1) || (mode === "snow" && idx === 2);
        layer.setOpacity?.(complete && allowed && (!fallbackForHour || idx === 0) ? 1 : 0);
        });
      }
    }
    // Layer stacking depends on which forecast frames participate, not on
    // the interpolation weight. Including the weight in this key caused
    // Leaflet bringToFront() (DOM reordering of 3–6 image layers) on every
    // playback tick, competing with network tile paint/decode.
    const key = spatialStackKey(plan.goals);
    if (key !== this.orderKey) {
      this.orderKey = key;
      // Explicitly bring the chosen forecast above an older held frame.
      // Never discard the previous frame until a replacement is ready.
      for (const step of plan.goals.keys()) {
        const frame = this.frames.get(step);
        if (!frame?.ready) continue;
        for (const layer of frame.layers) layer.bringToFront?.();
      }
    }
    if (plan.anchor !== null) this.lastDisplayedStep = plan.anchor;
    for (const [step, frame] of this.frames) {
      if (!frame.ready) continue;
      const goal = plan.goals.get(step) ?? 0;
      // SpatialFramePlan already provides the exact smooth physical blend
      // between the two *valid* adjacent hours. Applying a second easing
      // filter to each frame retained stale previous-hour imagery after the
      // clock advanced (e.g. hour 13 still alpha .269 at hour 14 with only
      // .006 requested blend). It also left the new hour under-opaque and
      // could repeatedly toggle the global fallback source. Use plan weights
      // directly, and clear any hour no longer participating immediately.
      // The forecast clock remains smoothly interpolated by this.blend.
      const value = goal;
      if (Math.abs(frame.opacity - value) < 0.01) continue;
      frame.opacity = value;
      for (const [idx, layer] of frame.layers.entries()) {
        const mode = this.diagnosticMode;
        const allowed = mode === "all" || (mode === "cloud" && idx === 0) ||
          (mode === "rain" && idx === 1) || (mode === "snow" && idx === 2);
        layer.setOpacity?.(allowed ? value : 0);
      }
    }
    // Cloud-only previews must not hide the real precipitation/snow fallback.
    // A complete ECMWF frame is required before turning it off.
    const completedOpacity = Array.from(this.frames.values()).reduce(
      (sum, frame) => sum + (frame.ready ? Math.max(0, frame.opacity) : 0), 0,
    );
    // A frame can be marked ready for the viewport just before the
    // world-copy jump or pinch update. Only real, revealed coverage at the
    // settled camera can retire the last geographically correct raster.
    let replacementReady = true;
    if (this.zoomSnapshot) {
      let replacementOpacity = 0;
      for (const step of [this.base, this.base + 1]) {
        const frame = this.frames.get(step);
        if (frame?.ready && !frame.viewportHeld && frame.opacity > 0 &&
            frame.coverageZoom === this.map?.getZoom() &&
            frame.tileGates.every(gate => gate.pending === 0) &&
            frame.coverageSnapshot?.().every(layer => layer.complete)) {
          replacementOpacity += frame.opacity;
        }
      }
      replacementReady = replacementOpacity >= 0.88;
    }
    const nextVisible = !fallbackForHour && this.diagnosticMode !== "fallback" &&
      completedOpacity >= 0.88 && replacementReady;
    if (nextVisible && !this.viewportMoving && Date.now() >= this.viewportSettleUntil) {
      this.clearZoomSnapshot("replacement-ready");
    } else if (nextVisible) {
      this.zoomSnapshot?.overlay.setOpacity(0);
    } else {
      this.showRetainedPixels();
    }
    if (spatialCoverageChanged(this.spatialVisible, nextVisible)) {
      this.spatialVisible = nextVisible;
      // Visibility changes require switching the fallback renderer. Repeated
      // identical callbacks were redundantly aborting fallback timers while
      // a large OM field was being decoded.
      if (nextVisible) {
        this.onLive?.();
      }
      else this.onMiss?.();
    }
    // The source may finish a new hourly raster between throttled 180ms
    // React/DOM clock paints (or after playback stops). Notify exactly on
    // a change in dominant, source-backed hour, never on every 20Hz blend.
    const dominant = this.spatialVisible
      ? [...this.frames.entries()]
        .filter(([step, frame]) => frame.ready && frame.opacity > 0.01 &&
          Number.isFinite(this.times[step]))
        .sort((a, b) => b[1].opacity - a[1].opacity)[0]?.[0] ?? null
      : null;
    if (dominant !== this.lastClockFrame) {
      this.lastClockFrame = dominant;
      this.onClockFrameChanged?.();
    }
  }

  /** Dispose all Leaflet image layers, timers and closures on map teardown.
   * React StrictMode can re-attach the same instance after effect cleanup.
   */
  dispose() {
    currentSpatialReadFile = null;
    this.metadataAbort?.abort();
    this.metadataAbort = null;
    if (this.map && this.updateBoundsListener) this.map.off("moveend", this.updateBoundsListener);
    this.clearZoomSnapshot();
    if (this.map && this.zoomStartListener) this.map.off("zoomstart", this.zoomStartListener);
    this.zoomStartListener = null;
    this.retrySpatialMetadata = null;
    this.metadataRetryAt = Infinity;
    if (this.map && this.moveStartListener) this.map.off("movestart", this.moveStartListener);
    if (this.map && this.moveEndListener) this.map.off("moveend", this.moveEndListener);
    if (this.map && this.moveListener) this.map.off("move", this.moveListener);
    this.updateBoundsListener = null;
    this.moveStartListener = null;
    this.moveEndListener = null;
    this.moveListener = null;
    this.viewportMoving = false;
    this.viewportHoldUntil = 0;
    if (this.viewportSettleTimer !== null) window.clearTimeout(this.viewportSettleTimer);
    this.viewportSettleTimer = null;
    this.viewportSettleUntil = 0;
    this.visible = false;
    this.playbackActive = false;
    this.seq += 1; // invalidate asynchronous frame and metadata callbacks
    this.onLive = null;
    this.onMiss = null;
    this.onClockFrameChanged = null;
    this.lastClockFrame = null;
    this.clear();
    this.viewportRenderer?.dispose();
    this.viewportRenderer = null;
    this.failedUntil.clear();
    this.spatialVisible = false;
    this.lastDisplayedStep = null;
    this.holdingPreviousFrame = false;
    this.fallbackForMissingHour = false;
    this.spatialBudget = { allow: true, reason: "regional", rasterSize: 1024 };
    this.protocolSettings = null;
    this.times = [];
    this.pinnedRun = null;
    this.adapter = null;
    this.map = null;
  }

  private clear() {
    for (const step of [...this.frames.keys()]) this.discardFrame(step);
    for (const timer of this.pendingTimers.values()) window.clearTimeout(timer);
    this.pendingTimers.clear();
    this.loading.clear();
  }
}
