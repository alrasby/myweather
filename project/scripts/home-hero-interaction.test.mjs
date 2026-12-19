import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const read = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("weather animation is behind the upper cards, not a child of scrolling temperature content", () => {
  const home = read("project/src/components/weather/HomeScreen.tsx");
  const app = read("project/src/components/weather/WeatherApp.tsx");
  const sky = read("project/src/components/weather/SkyBackdrop.tsx");
  const style = read("project/src/styles.css");
  assert.ok(home.includes('className="temp-under-orb'), "keep original temperature layout");
  assert.ok(!home.includes("<HeroClouds"), "remove cloud canvas that was glued to the hero card");
  assert.ok(sky.includes("heroWeather ? <HeroPrecipitation"), "retain only weather-driven precipitation in sky scene");
  assert.ok(app.includes('heroWeather={tab === "home" && !placesOpen && sky !== null}'));
  assert.ok(style.includes(".wx-hero-atmosphere") && style.includes("pointer-events: none;"));
  assert.ok(style.includes("height: calc(var(--sat, env(safe-area-inset-top, 0px)) + 14.1rem + 5mm)"), "precipitation follows the cloud deck, not half the screen");
});

test("hero weather scene is bounded to low frame rate, pauses outside viewport and supports accessibility", () => {
  const sky = read("project/src/components/weather/SkyBackdrop.tsx");
  for (const phrase of [
    'data-hero-weather="precipitation-only"', 'IntersectionObserver', 'document.hidden',
    'prefers-reduced-motion: reduce', 'ResizeObserver', 'window.setTimeout', '65)',
    'heroAtmosphere(code, cover, wind)', 'if (plan.precipitation === "none") return;',
    'plan.precipitation', 'observer?.disconnect()',
  ]) assert.ok(sky.includes(phrase), phrase);
});

test("saved-city gestures ignore nested horizontal scrollers and preserve vertical refresh", () => {
  const home = read("project/src/components/weather/HomeScreen.tsx");
  assert.ok(home.includes('citySwipeTarget(swipeIds, activeId, dx, dy, lang === "ar")'));
  assert.ok(home.includes(".overflow-x-auto"));
  assert.ok(home.includes("Math.abs(dy) > Math.abs(dx) * 1.2"));
  assert.ok(home.includes("hideAlertsAfterPull();"));
  assert.ok(home.includes("navigateSwipe(target)"));
  assert.ok(home.includes("onTouchCancel"));
});

test("upper sky fades softly behind cards with no scrolling shelf or full-screen rain", () => {
  const css = read("project/src/styles.css");
  const sky = css.split(".sky-clouds.is-deck {")[1]?.split("}")[0];
  const hero = css.split(".wx-hero-atmosphere {")[1]?.split("}")[0];
  assert.ok(sky && hero, "ambient cloud deck and localized precipitation must exist");
  assert.ok(sky.includes("0.82") && sky.includes("0.45") && sky.includes("0.12"));
  assert.ok(hero.includes("position: absolute") && hero.includes("pointer-events: none"));
  assert.ok(hero.includes("top: 0;"), "rain/snow start at the cloud ceiling, not halfway down the screen");
  assert.ok(hero.includes("height: calc(var(--sat, env(safe-area-inset-top, 0px)) + 14.1rem + 5mm)"), "weather is restricted to cloud-deck height");
  assert.ok(hero.includes("rgb(0 0 0 / 0.36) 5%") && hero.includes("#000 19%"), "upper rain/snow materializes smoothly through the cloud deck");
  assert.ok(!hero.includes("inset: -0.55rem"), "hero is no longer glued to the scrolling temperature card");
  assert.ok(hero.includes("0.73") && hero.includes("0.27") && hero.includes("0.07"));
  assert.ok(hero.includes("transparent 100%"), "feather both ends of the atmosphere");
});

test("refresh keeps cached city data visible and ignores superseded responses", () => {
  const store = read("project/src/weather/store.ts");
  assert.ok(store.includes("const generation = ++activeLoadGeneration"), "each request must have its own generation");
  assert.ok(store.includes("generation !== activeLoadGeneration"), "out-of-order results must be ignored");
  assert.ok(store.includes("cached?.bundle ?? estimateBundle(place)"), "cached city forecasts should survive a refresh");
  assert.ok(store.includes("stale: !!get().bundle"), "clearing cache must not blank the currently visible forecast");
});

test("city navigation and settings controls retain UX without redesign", () => {
  const home = read("project/src/components/weather/HomeScreen.tsx");
  const settings = read("project/src/components/weather/SettingsScreen.tsx");
  assert.ok(!home.includes("scroller.current.scrollTop = 0"), "city swipes should not reset vertical scroll");
  for (const field of ["rainFrom", "windFrom", "dustFrom"]) {
    assert.ok(settings.includes(`<Field label={t(lang, "${field}")} inline>\n          <Chips\n            disabled={!prefs.alerts}`),
      `${field} must not be keyboard-activatable when alerts are off`);
  }
  assert.ok(settings.includes('aria-label={title}'), "switches need accessible names");
});

test("both interactive cloud layers fade away before hourly cards scroll beneath them", () => {
  const app = read("project/src/components/weather/WeatherApp.tsx");
  const sky = read("project/src/components/weather/SkyBackdrop.tsx");
  const home = read("project/src/components/weather/HomeScreen.tsx");
  const css = read("project/src/styles.css");
  assert.ok(!app.includes("showClouds={false}"), "restore dynamic weather-driven sky clouds");
  assert.ok(app.includes("<SkyBackdrop"), "preserve responsive sky, sun and moon");
  assert.ok(sky.includes("showClouds ? <CloudField"), "restore original CloudField lifecycle");
  assert.ok(sky.includes("heroWeather ? <HeroPrecipitation"), "local rain/snow is drawn apart from unified cloud field");
  assert.ok(!home.includes("<HeroClouds"), "no cloud canvas on the scrolling hero");
  assert.ok(home.includes("onScroll={syncCloudsWithScroll}"), "tie both cloud layers to the real Home scroller");
  assert.ok(home.includes("top / 200"), "fully fade the clouds before cards reach the sky band");
  assert.ok(home.includes("t * t * (3 - 2 * t)"), "use smoothstep, avoiding abrupt opacity cuts");
  assert.ok(home.includes('style.removeProperty("--wx-cloud-scroll-opacity")'), "reset cloud visibility on leaving Home");
  assert.ok(css.split(".sky-clouds {")[1]?.split("}")[0]?.includes("opacity: var(--wx-cloud-scroll-opacity, 1)"));
  assert.ok(css.split(".wx-hero-atmosphere {")[1]?.split("}")[0]?.includes("opacity: var(--wx-cloud-scroll-opacity, 1)"));
});

test("15-day card receives subtle polish without changing its structure or baseline palette", () => {
  const home = read("project/src/components/weather/HomeScreen.tsx");
  const css = read("project/src/styles.css");
  assert.ok(home.includes("wx-daily-card") && home.includes("wx-daily-row"));
  assert.ok(home.includes("wx-daily-reveal"));
  assert.ok(css.includes("@keyframes wx-day-reveal") && css.includes("prefers-reduced-motion: reduce"));
  assert.ok(css.includes(".wx-daily-card .wx-daily-row"));
  const effectiveGlass = css.slice(css.indexOf("/* Calm Material-3-inspired"));
  assert.match(effectiveGlass, /\.wx-card\s*\{[^}]*backdrop-filter:\s*none/s);
});

test("visible version stays 1.0.0 while upgrade-safe Android code advances to 100", () => {
  const gradle = read("project/android/app/build.gradle");
  const workflow = read(".github/workflows/android-play-candidate.yml");
  assert.ok(gradle.includes('versionCode 100') && gradle.includes('versionName "1.0.0"'));
  assert.ok(workflow.includes("versionCode='100' versionName='1.0.0'"));
});

test("Android Auto weather uses trusted Car App templates and the existing forecast snapshot", () => {
  const gradle = read("project/android/app/build.gradle");
  const manifest = read("project/android/app/src/main/AndroidManifest.xml");
  const service = read("project/android/app/src/main/java/net/nabdhserv/myweather/WeatherCarAppService.java");
  const descriptor = read("project/android/app/src/main/res/xml/automotive_app_desc.xml");
  assert.ok(gradle.includes('androidx.car.app:app:1.7.0'));
  assert.ok(gradle.includes('androidx.car.app:app-projected:1.7.0'));
  assert.ok(manifest.includes('androidx.car.app.category.WEATHER'));
  assert.ok(manifest.includes('android:value="7"'));
  assert.ok(manifest.includes('com.google.android.gms.car.application'));
  assert.ok(descriptor.includes('<uses name="template" />'));
  assert.ok(service.includes('new ListTemplate.Builder()'));
  assert.ok(service.includes('WeatherWidget.readPayload(WeatherWidget.prefs(getCarContext()))'));
  assert.ok(service.includes('hosts_allowlist_sample'));
  assert.ok(service.includes('ApplicationInfo.FLAG_DEBUGGABLE'));
  assert.ok(!service.includes('import java.net.HttpURLConnection') && !service.includes('import android.webkit.WebView'));
});

test("saved city paging works on clickable daily rows, including Android touchcancel", () => {
  const home = read("project/src/components/weather/HomeScreen.tsx");
  assert.ok(home.includes('style={{ touchAction: "pan-y" }}'));
  assert.ok(home.includes('const swipeLast = useRef'));
  assert.ok(home.includes('swipeLast.current = { x: point.clientX, y: point.clientY }'));
  assert.ok(home.includes('onTouchCancel={() => {'));
  assert.ok(home.includes('if (target) navigateSwipe(target);'));
  const selector = home.split('const nested = target?.closest(')[1]?.split(';')[0] ?? "";
  assert.ok(!selector.includes("'button,"), "forecast day buttons must not block city swipe");
  assert.ok(selector.includes(".overflow-x-auto"), "nested hourly ribbon must handle its own gestures");
});
test("rain spatial failures reduce fallback delay without extra grid budgets", () => {
  const map = read("project/src/components/weather/MapScreen.tsx");
  assert.ok(map.includes('map.getZoom() <= 5 ? 1600 : 4500'),
    "broad views must use real global fallback promptly while regional ECMWF retains a bounded grace");
  assert.ok(map.includes('modelRef.current?.isSpatialVisible()'));
  assert.ok(map.includes('const budget = 4200;'));
});

test("GPS preview navigation never persists as a saved city", () => {
  const home = read("project/src/components/weather/HomeScreen.tsx");
  assert.ok(home.includes("citySwipeOrder(places.map((p) => p.id), gpsPreview?.id, peek?.id)"));
  assert.ok(home.includes("else if (gpsPreview?.id === target) locatePlace(gpsPreview)"));
  assert.ok(!home.includes("addPlace(gpsPreview)"));
});

test("rain/snow hero visuals remain conditional on real weather code and clipped to sky", () => {
  const sky = read("project/src/components/weather/SkyBackdrop.tsx");
  const css = read("project/src/styles.css");
  const app = read("project/src/components/weather/WeatherApp.tsx");
  assert.ok(sky.includes('heroAtmosphere(code, cover, wind)'));
  assert.ok(sky.includes('plan.precipitation === "snow"'));
  assert.ok(sky.includes('if (plan.precipitation === "snow")') &&
            sky.includes('} else if (plan.precipitation === "rain")'),
            "rain/snow rendered by distinct WMO-gated paths");
  assert.ok(app.includes('heroWeather={tab === "home" && !placesOpen'));
  assert.ok(css.includes('height: calc(var(--sat, env(safe-area-inset-top, 0px)) + 14.1rem + 5mm)'));
});

test("wind zoom transitions reset obsolete trails without changing wind physics", () => {
  const engine = read("project/src/weather/glField.ts");
  assert.ok(engine.includes('map.on("zoomend", this.onZoom)'));
  assert.ok(engine.includes('this.map?.off("zoomend", this.onZoom)'));
  assert.ok(engine.includes("if (this.kind === 0) this.particles.length = 0"), "pan and zoom must release obsolete particle positions, not only tails");
  assert.ok(engine.includes("this.windStep(lat, lon, cur"));
});

test("source-backed rain fallback can play while full ECMWF decodes; no fake or stale layer", () => {
  const model = read("project/src/weather/modelField.ts");
  const engine = read("project/src/weather/glField.ts");
  const map = read("project/src/components/weather/MapScreen.tsx");
  assert.ok(engine.includes('hasSourceRain(): boolean'));
  assert.ok(engine.includes('!grid.id.startsWith("est|")'));
  assert.ok(model.includes("setSourceBackedFallback(available: boolean)"));
  assert.ok(model.includes("chooseWeatherSource(readySteps.has(this.base), this.sourceBackedFallback"), "actual fallback is selected only when current ECMWF data are incomplete");
  assert.ok(model.includes("completedOpacity >= 0.88"), "cloud preview must not hide real rain/snow fallback");
  assert.ok(map.includes("rainPlaybackQuickRef.current?.()"));
  assert.ok(map.includes("engine.hasSourceRain()"));
  assert.ok(map.includes("info.playbackWaitingMs >= 1800"));
});

test("a missing rain grid uses a stable forecast time reference, never Date.now per tick", () => {
  const engine = read("project/src/weather/glField.ts");
  const helper = read("project/src/weather/weatherPlayback.ts");
  assert.ok(engine.includes("this.rainForecastTime(grid, candidate)"));
  assert.ok(engine.includes("this.rainForecastTime(grid, this.hour)"));
  assert.ok(helper.includes("rainClockWithoutGrid(startMs: number, hour: number)"));
  assert.ok(engine.includes("if (usable(this.global) && this.detailFillsView(this.global)) return this.global;"), "real global data must also meet visible raster-quality constraints");
});

test("regression: map does not mount PR81 duplicate safety grids or defer spatial frames during dragging", () => {
  const map = read("project/src/components/weather/MapScreen.tsx");
  const model = read("project/src/weather/modelField.ts");
  const wind = read("project/src/weather/glField.ts");
  assert.ok(map.includes("const underlay = L.tileLayer(imageryUrl"));
  assert.ok(!map.includes("underlay4") && !map.includes("underlay5"));
  assert.ok(!model.includes("canReuseSpatialWindow(this.decodeWindow"), "never reuse a stale OM decode window");
  assert.ok(!model.includes("mapInteractions > 0"), "do not freeze frame scheduler after unmatched Leaflet events");
  assert.ok(!wind.includes("now - this.last < 32"), "never throttle wind by incorrectly skipping map animation frames");
});

test("regression: fallback and ECMWF are switched atomically, not alpha-composited into rectangular artifacts", () => {
  const model = read("project/src/weather/modelField.ts");
  assert.ok(model.includes("chooseWeatherSource(readySteps.has(this.base)"));
  assert.ok(model.includes("const preview = !fallbackForHour && !cooldown"), "only show cloud preview when no incompatible fallback product is visible");
  assert.ok(model.includes("(!fallbackForHour || idx === 0)"), "never duplicate fallback rain/snow with partial ECMWF precipitation");
  assert.ok(model.includes("const value = goal;"), "model validity and temporal blend weights must be applied exactly, without ghosting previous ECMWF hours");
  assert.ok(model.includes("!fallbackForHour && this.diagnosticMode"));
});

test("regression: wind particles reproject to nearest world and reset trails at pan start", () => {
  const wind = read("project/src/weather/glField.ts");
  assert.ok(wind.includes("nearestWorldLongitude(lon, map.getCenter().lng)"));
  assert.ok(wind.includes('map.on("movestart", this.onMoveStart)'));
  assert.ok(wind.includes('this.map?.off("movestart", this.onMoveStart)'));
  assert.ok(wind.includes("for (const p of this.particles) p.trail.length = 0"));
});

test("ECMWF remains visible through short playback seeks; real-data fallback activates only after bounded wait", () => {
  const map = read("project/src/components/weather/MapScreen.tsx");
  assert.ok(map.includes("const hasRealRain = engine.hasSourceRain()"));
  assert.ok(map.includes("!engine.playing || !modelRef.current?.isSpatialVisible()"));
  assert.ok(map.includes("info.playbackWaitingMs >= 1600"));
  assert.ok(map.includes("setSourceBackedFallback(needFallback)"));
});

test("wind flings replenish the VISIBLE viewport rather than keeping an old offscreen particle budget", () => {
  const engine = read("project/src/weather/glField.ts");
  const start = engine.split("private onMoveStart = () => {")[1]?.split("  private onMove =")[0];
  const settle = engine.split("private onMove = () => {")[1]?.split("  private onZoom =")[0];
  assert.ok(start?.includes("this.particles.length = 0"), "pan start discards outdated particle positions");
  assert.ok(settle?.includes("this.particles.length = 0"), "after inertia the new viewport is fully seeded");
  assert.ok(settle?.includes("this.drawParticles(0)"), "draw new positions without waiting for old lifetimes");
  assert.ok(engine.includes("const bornCap = 110"), "bounded seeding avoids a single-frame CPU spike");
});

test("fallback rain grid cells must not become large blurry polygons after zoom", () => {
  const field = read("project/src/weather/glField.ts");
  const quality = read("project/src/weather/rainRasterQuality.ts");
  assert.ok(field.includes("usablePrecipitationGrid(") && field.includes("grid.lonSpan, grid.cols"), "verify geographic resolution before drawing fallback");
  assert.ok(field.includes("const worldCoversView = usable(world) && this.detailFillsView(world);"));
 assert.ok(field.includes("if (worldCoversView) return world;"));
  assert.ok(field.includes("if (usable(this.detail) && this.detailFillsView(this.detail))"));
  assert.ok(quality.includes("Math.max(horizontalPixels, verticalPixels) <= maxCellPixels"), "rain resolution must account for longitude and latitude scale");
  assert.ok(field.includes('!grid.id.startsWith("est|")'), "no estimated rain tiles");
});

test("wind streamline seeds and per-frame advection share one Mercator-correct projection", () => {
  const engine = read("project/src/weather/glField.ts");
  const seed = engine.split("private seedWindTrail(")[1]?.split("private spawnRain(")[0];
  assert.ok(seed?.includes("windScreenStepDegrees(la, zoom, 2.4, 1)"));
  assert.ok(engine.includes("windScreenStepDegrees(lat, zoom, pxPerSec, dt)"));
  assert.ok(!seed?.includes("lo -= ((cur.u / mag) * deg) / cos"));
});

test("map painting performs only one viewport projection for each wind/temperature frame", () => {
  const src = read("project/src/weather/glField.ts");
  const frame = src.split("private frame = (now: number) => {")[1]?.split("private emit()")[0] ?? "";
  assert.ok(frame.includes("if (cycloneDue && !fallbackDue) this.pinView()"), "only cyclone-only frames need a separate viewport sync");
  assert.ok(frame.includes("if (fallbackDue) {") && frame.includes("this.drawField()"), "normal frame draws must keep working");
  assert.ok(src.includes("private drawField() {") && src.includes("this.syncViewport()"), "field painting still uses current map geometry");
});

test("loaded ECMWF tiles avoid a second rectangular alpha fade on top of frame-level interpolation", () => {
  const css = read("project/src/styles.css");
  assert.ok(css.includes("Weather tiles must use Leaflet\'s own loaded-tile opacity"), "native loaded-tile renderer owns opacity");
  assert.ok(!css.includes("transition: opacity 160ms ease-out;"), "remove duplicate tile-level alpha fades");
  assert.ok(!css.includes("transition: opacity 160ms ease-out"), "use only Leaflet and ECMWF frame-level fading");
  assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"), "existing reduced-motion support remains");
  const model = read("project/src/weather/spatialTilePolicy.ts");
  assert.ok(model.includes("updateWhenIdle: true") &&
    model.includes("keepBuffer: pixels === 1024 ? 0 : 1"),
    "512px ECMWF retains one real-tile ring while 1024px mobile regions stay unbuffered");
});

test("rain regional fallback starts slightly sooner after release without changing source budgets", () => {
  const map = read("project/src/components/weather/MapScreen.tsx");
  assert.ok(map.includes("window.setTimeout(pullView, 220)"));
  assert.ok(map.includes("viewAc?.abort()"));
  assert.ok(map.includes("modelRef.current?.isSpatialVisible()"));
  assert.ok(map.includes("const budget = 4200;"));
});

test("map raster city labels no longer stretch during pinch and do not steal initial imagery requests", () => {
  const map = read("project/src/components/weather/MapScreen.tsx");
  const labels = read("project/src/weather/rasterZoomLabels.ts");
  assert.ok(map.includes("manageRasterZoomLabels(map, labelTiles, labels"));
  assert.ok(map.includes("updateWhenIdle: true, updateWhenZooming: false"), "labels update on settled view only");
  assert.ok(map.includes('imagery.on("tileload", mountLabels)'), "request satellite imagery before optional label tiles");
  assert.ok(map.includes('window.setTimeout(mountLabels, 800)'), "bounded initial label delay");
  assert.ok(map.includes('window.clearTimeout(labelMountTimer)'), "no background callback after map unload");
  assert.ok(labels.includes('map.on("zoomstart", onZoomStart)'));
  assert.ok(labels.includes('map.on("zoomend", onZoomEnd)'));
  assert.ok(labels.includes('layer.isLoading()'), "wait for actual raster labels, not arbitrary timeout");
  assert.ok(labels.includes('map.on("unload", dispose)'), "event handlers released on map removal");
});

test("weather hero uses one atmospheric cloud generator, with precipitation-only upper-band animation", () => {
  const sky = read("project/src/components/weather/SkyBackdrop.tsx");
  const css = read("project/src/styles.css");
  const model = read("project/src/weather/modelField.ts");
  assert.ok(sky.includes("showClouds ? <CloudField"), "one ambient weather-dependent cloud field");
  assert.ok(sky.includes("heroWeather ? <HeroPrecipitation"), "real state controls upper rain and snow");
  assert.ok(!sky.includes("heroCloudTextures") && !sky.includes("heroSpriteCache"), "no repeated cloud sprite attached to temperature text");
  assert.ok(!sky.includes("for (let i = 0; i < plan.clouds"), "no second cloud bank loop");
  assert.ok(sky.includes("const density = heroAtmosphere(code, cover, 0).coverage"), "cloud transparency adapts to city WMO and cover");
  assert.ok(sky.includes('if (heroAtmosphere(code, cover, wind).precipitation === "none") return null'), "no empty precip animation in sunny cities");
  assert.ok(sky.includes('plan.precipitation === "snow"'), "snow retains existing weather-specific particle type");
  assert.ok(css.includes("height: calc(var(--sat, env(safe-area-inset-top, 0px)) + 14.1rem + 5mm)"), "precip stays clipped to the cloud-deck region");
  assert.ok(css.includes("opacity: var(--wx-cloud-scroll-opacity, 1)"), "sky and precipitation scroll away gradually");
  assert.ok(model.includes("const preview = !fallbackForHour && !cooldown"), "never composite partial ECMWF cloud tiles over different fallback model");
  assert.ok(!model.includes("coldCloudPreview"), "no mixed-source first-paint exception");
});

test("map viewport reveal stages new ECMWF tiles and retains a coarser satellite floor", () => {
  const map = read("project/src/components/weather/MapScreen.tsx");
  const src = read("project/src/weather/modelField.ts");
  const queue = read("project/src/weather/modelFrameQueue.ts");
  const satellite = read("project/src/weather/satelliteBasemap.ts");
  assert.ok(src.includes('tileGate.hold(event.tile as SpatialTileNode)'));
  assert.ok(src.includes('layer.on("load", () => {') &&
    src.includes("frame.tileGates.forEach((gate) => gate.release())"));
  assert.ok(src.includes("frame.renderGeneration.ready() && frame.loaded.every(Boolean)"),
    "stage release must wait for the whole ECMWF viewport or a tile error");
  assert.ok(src.includes('layer.on("tileunload", (event)'));
  assert.ok(src.includes("canStageSpatialRefresh(lastCompletedView, rasterView())"),
    "stage only same-zoom small-area updates; show new pixels immediately on large pans");
  assert.ok(src.includes("frame.tileGates.forEach((gate) => gate.release());"),
    "previous held tiles cannot survive an invalidated viewport");
  assert.ok(src.includes('map.on("move", onMove)'));
  assert.ok(src.includes('significantSpatialMove(origin,'));
  assert.ok(queue.includes("const cancel = deferred || deferNewSpeculation ? []"),
    "pending current-viewport work and already-started lookahead should not be cancelled for brief pan");
  assert.ok(satellite.includes("SATELLITE_UNDERLAY_NATIVE_ZOOM = 4"));
  assert.ok(map.includes("maxNativeZoom: SATELLITE_UNDERLAY_NATIVE_ZOOM"));
});

test("visible ECMWF viewport interrupts obsolete prefetch and stages nonblocking snowfall", () => {
  const src = read("project/src/weather/modelField.ts");
  const scheduler = read("project/src/weather/modelFrameQueue.ts");
  assert.ok(src.includes('map.on("movestart", onMoveStart)'));
  assert.ok(src.includes('map.on("moveend", onMoveEnd)'));
  assert.ok(src.includes('if (step !== this.base) this.discardFrame(step)'));
  assert.ok(src.includes('this.viewportMoving || now < this.viewportHoldUntil'));
  assert.ok(src.includes('this.map.off("movestart", this.moveStartListener)'));
  assert.ok(src.includes('if (frame?.snowStartTimer !== undefined) window.clearTimeout(frame.snowStartTimer)'));
  assert.ok(src.includes('if (index < 2) layer.addTo(map)'));
  assert.ok(src.includes('frame.snowStartTimer = window.setTimeout(mountSnow, 1300)'));
  assert.ok(src.includes('made[0]!.on("tileload", mountSnow)'));
  assert.ok(scheduler.includes("visibleRefreshAgeMs < grace"));
  assert.ok(src.includes("const ready = spatialFrameReadyDuringRefresh("),
    "keep previously rendered ECMWF field while only a viewport refresh is pending");
  assert.ok(src.includes("const preview = !fallbackForHour && !cooldown"),
    "never overlay an incompatible fallback beneath partial ECMWF weather");
});

test("cloud field uses seamless single-pass pattern and moon respects the city's horizon", () => {
  const sky = read("project/src/components/weather/SkyBackdrop.tsx");
  const app = read("project/src/components/weather/WeatherApp.tsx");
  const astro = read("project/src/weather/astro.ts");
  assert.ok(sky.includes('ctx.createPattern(field.canvas, "repeat")'), "one continuously repeated cloud texture");
  assert.ok(sky.includes("x / (w - 1)"), "cloud edges match in the periodic texture");
  assert.ok(!sky.includes("const overlap = 1 / dpr"), "no double-alpha cloud seam");
  assert.ok(sky.includes("celestial.moon"), "moon visibility comes from its actual horizon pass, including daylight");
  assert.ok(app.includes("celestialMotion(place.lat, place.lon, clock, sky?.daily)"));
  assert.ok(astro.includes("return moonAlt(now, lat, lon) > rad(0.13)"));
});

test("home sky renders gently but never competes with weather map tile decoding offscreen", () => {
  const sky = read("project/src/components/weather/SkyBackdrop.tsx");
  const app = read("project/src/components/weather/WeatherApp.tsx");
  assert.ok(app.includes('animateClouds={tab === "home" && !placesOpen && sky !== null}'));
  assert.ok(sky.includes('animate={animateClouds}'));
  assert.ok(sky.includes("if (!alive || !animate || document.hidden) return"), "no animation under foreground map or hidden tab");
  assert.ok(sky.includes("window.setTimeout(() => {") && sky.includes("}, 25);"), "bounded 24fps cloud drift, not continuous 60fps repaint");
  assert.ok(sky.includes('document.addEventListener("visibilitychange", onVisibility)'));
  assert.ok(sky.includes('document.removeEventListener("visibilitychange", onVisibility)'));
  assert.ok(sky.includes("pause();") && sky.includes("ro.disconnect();"));
});
test("one viewport generation publishes consistent model layers and retains satellite parent tiles", () => {
  const src = read("project/src/weather/modelField.ts");
  const generation = read("project/src/weather/spatialRenderGeneration.ts");
  const map = read("project/src/components/weather/MapScreen.tsx");
  assert.ok(src.includes("frame.renderGeneration.begin(incomplete)"),
    "a gesture must adopt unfinished layers rather than dropping their load events");
  assert.ok(src.includes("frame.layerGeneration[index] = adopted"));
  assert.ok(src.includes("frame.renderGeneration.loaded(index, frame.layerGeneration[index]!)"));
  assert.ok(src.includes("frame.renderGeneration.ready() && frame.loaded.every(Boolean)"));
  assert.ok(generation.includes("for (const index of inFlight) this.started.add(index)"));
  assert.ok(src.includes("layer.isLoading?.() !== false"), "only real settled Leaflet queues may be recovered");
  const handoff = read("project/src/weather/satelliteBasemap.ts");
  assert.ok(map.includes("satelliteHandoffDecision({") &&
    map.includes("detailComplete: detail.complete") &&
    map.includes("underlayComplete: low.complete") &&
    map.includes("worldComplete: world.complete"),
    "parent removal requires real viewport coverage, not a drained tile queue");
  assert.ok(handoff.includes("!state.worldComplete && !state.detailComplete") &&
    handoff.includes("!state.underlayComplete && !state.detailComplete"),
    "keep real Esri source protection until a replacement covers the screen");
  assert.ok(map.includes("if (!decision.underlay && map.hasLayer(underlay)) underlay.remove()") &&
    map.includes("if (!decision.worldParent && map.hasLayer(worldParent)) {") &&
    map.includes("worldParent.remove();"),
    "retire redundant native-z2/z4 grids without leaving opacity-hidden network requests");
  assert.ok(map.includes('layer.on("tileload", syncUnderlay)') &&
    map.includes('layer.on("load", syncUnderlay)'),
    "recheck certification when actual images arrive, not only at zoomend");
  assert.ok(map.includes("satelliteRaster: satelliteDiagnosticsRef.current?.() ?? null"),
    "provide opt-in basemap coverage separately from weather source readiness");
  assert.ok(map.includes("const pixels = map!.getPixelBounds()") &&
            map.includes("const size = layer.getTileSize()"),
    "Esri image coverage must audit EVERY visible map tile, not merely loaded buffered tiles");
  assert.ok(map.includes('map.on("zoomstart", onSatelliteZoomStart)') &&
    map.includes('map.on("zoomend", onSatelliteZoomEnd)') &&
    map.includes('zooming = true;'),
    "preserve georeferenced source parents while WebView pinch transforms settle");
  assert.ok(!map.includes("detailedReady = !detailedErrors;"),
    "queue-drain must not masquerade as complete visible satellite coverage");
});

test("ECMWF viewport renderer reuses decoded data, limits retained states and supports rollback", () => {
  const model = read("project/src/weather/modelField.ts");
  const engine = read("project/src/weather/spatialViewportRenderer.ts");
  const worker = read("project/src/weather/spatialViewportRaster.worker.ts");
  const screen = read("project/src/components/weather/MapScreen.tsx");
  assert.ok(model.includes("maxStatesWithData: 6") && model.includes("rasterSize <= 512 ? 4 : 6"),
    "protect the three current ECMWF sources with bounded model cache on global mobile maps");
  assert.ok(model.includes('new SpatialViewportRenderer(this.compactSpatialTiles && !legacyOverride,'),
    "custom ECMWF raster stays conditional on Android non-isolated WebView and rollback");
  assert.ok(model.includes('() => this.base'), "renderer must receive the live requested forecast hour");
  assert.ok(model.includes('this.viewportRenderer?.handler ?? omProtocol'));
  assert.ok(model.includes('this.viewportRenderer?.dispose()'));
  assert.ok(engine.includes('type: "arrayBuffer"'), "decode OM through official protocol without duplicate first-tile paint");
  assert.ok(engine.includes("resolveCurrentSpatialState("),
    "always validate current viewport before selecting cached model states");
  assert.ok(!engine.includes("private pendingData = new Map"),
    "do not duplicate upstream's .om request coalescing across invalid viewport bounds");
  assert.ok(engine.includes("MAX_WORKER_DATA = 32 * 1024 * 1024"),
    "bounded worker memory must cover the full Gaussian ECMWF IFS grid");
  assert.ok(engine.includes("this.admission.acquire(signal)"),
    "worker congestion must wait instead of immediately switching to legacy raster");
  assert.ok(engine.includes("peakWaiting: this.admission.peakWaiting"),
    "track queue pressure for real-device diagnosis");
  assert.ok(screen.includes("viewportRenderer.reasons"),
    "explain every legacy raster fallback instead of hiding its cause");
  assert.ok(engine.includes('slot.cache.has(job.dataKey)'), "reuse decoded raster data across tiles");
  assert.ok(worker.includes("GridFactory.create"), "preserve official ECMWF grid interpolation");
  assert.ok(screen.includes("viewportRenderer.renderP95Ms"), "render timing must be visible to QA");
});

test("mobile weather displays complete same-run ECMWF layers without per-variable first-paint succession", () => {
  const src = read("project/src/weather/modelField.ts");
  const policy = read("project/src/weather/spatialTilePolicy.ts");
  const planner = read("project/src/weather/modelFrameQueue.ts");
  assert.ok(policy.includes("COMPACT_SPATIAL_TILE_SIZE = 1024"));
  assert.ok(src.includes("useCompactSpatialTiles(nativeApp(), globalThis.crossOriginIsolated === true)"));
  assert.ok(src.includes("tile_size=${this.spatialBudget.rasterSize}"),
    "global cloud/rain/snow sampling reduces GPU/worker cost without removing ECMWF");
  assert.ok(src.includes("const preview = !this.compactSpatialTiles &&"));
  assert.ok(src.includes("frame.renderGeneration.ready() && frame.loaded.every(Boolean)"),
    "small viewport reveals must be synchronized across all 3 layers");
  assert.ok(planner.includes("prepareNext ? requested + 1 : -1"));
});

test("rain map playback remains silent while the real ECMWF fallback and diagnostics work", () => {
  const map = read("project/src/components/weather/MapScreen.tsx");
  const model = read("project/src/weather/modelField.ts");
  const engine = read("project/src/weather/glField.ts");
  for (const hidden of [
    "جاري تجهيز التوقع التالي", "تحميل التوقعات أبطأ من المعتاد",
    "Forecast loading is slow", "Preparing next forecast", "weatherLoadPhase",
    "weatherLoadingPhase", "aria-live=\"polite\"",
  ]) assert.ok(!map.includes(hidden), `remove visual playback alert: ${hidden}`);
  assert.ok(map.includes("info.playbackWaitingMs >= 1600"), "keep genuine real-data fallback timing");
  assert.ok(map.includes("rainPlaybackQuickRef.current?.()"), "keep real rain prefetch for stalled playback");
  assert.ok(map.includes("modelRef.current?.diagnostics()"), "keep diagnostic panel data");
  assert.ok(engine.includes("weatherWaitSince"), "retain accurate silent playback buffering");
  assert.ok(model.includes("canAdvanceSpatialTime("), "retain real forecast-hour readiness gate");
});

test("existing cached coastal and inland cities refresh marine tides once on upgrade", () => {
  const api = read("project/src/weather/api.ts");
  const store = read("project/src/weather/store.ts");
  const types = read("project/src/weather/types.ts");
  assert.ok(api.includes("marineVersion: 3"), "new forecasts record marine model schema");
  assert.ok(api.includes("cached.bundle.marineVersion === 3"), "legacy cache must be upgraded");
  assert.ok(store.includes("cached.bundle.marineVersion === 3"), "store short-circuit must honor marine cache upgrade");
  assert.ok(types.includes("marineVersion?: 1 | 2 | 3"), "old bundles remain readable");
});

test("tidal detail card stays below weather detail cards and is hidden without actual sea data",()=>{
 const sky=read("project/src/components/weather/SkyCards.tsx");
 const tide=read("project/src/weather/marineTides.ts");
 const anchor=sky.indexOf('export function DetailCards(');
 const detailEnd=sky.indexOf('\nfunction Stat(',anchor);
 const detail=sky.slice(anchor,detailEnd);
 const cards=detail.indexOf('<div className="grid grid-cols-2 gap-3">');
 const placement=detail.indexOf('{showTides ? <TideCard');
 assert.ok(cards>=0&&placement>cards,"TideCard must follow pressure/visibility details");
 assert.equal(detail.split('<TideCard').length-1,1,"only one tide card placement");
 assert.ok(detail.includes('hasDisplayableCoastalTide(bundle.marine, now)'),
  "never show for inland places or missing real sea-level data");
 assert.ok(!sky.includes('Tide data is unavailable for this location right now'),
  "do not surface a misleading error to a non-coastal city");
 assert.ok(tide.includes('marineGridDistanceKm('),
  "retain nearest marine source cell sanity check");
});

test("old coastal classifications cannot flash a stale tide card during upgrade",()=>{
 const sky=read("project/src/components/weather/SkyCards.tsx");
 const api=read("project/src/weather/api.ts");
 assert.ok(sky.includes("bundle.marineVersion === 3 &&") && sky.includes("hasDisplayableCoastalTide(bundle.marine, now)"));
 assert.ok(sky.includes("coastalDistanceKm(place.lat, place.lon)") && sky.includes("COASTAL_CITY_MAX_KM"),
   "global PyFES must independently check the actual coastline before contacting the service");
 assert.ok(sky.includes("astronomicalTide !== null"), "marine grid failure must not hide a sourced EOT20 tide");
 assert.ok(api.includes("cached?.bundle.marineVersion === 3 && cached.bundle.marine?.coastal"));
});

test("estimated coastal tide readings are visible and clearly distinguished from astronomical PyFES", () => {
  const ui = read("project/src/components/weather/SkyCards.tsx");
  assert.ok(ui.includes("modelTideForecast(tidePoints, now)"), "do not fabricate tide values");
  assert.ok(ui.includes('time={tide.nextHigh ? formatHour24('), "display available source-derived high");
  assert.ok(ui.includes('time={tide.nextLow ? formatHour24('), "display available source-derived low");
  assert.ok(ui.includes('formatSignedMeters(tide.nextHigh.level, lang)'));
  assert.ok(ui.includes('formatSignedMeters(tide.nextLow.level, lang)'));
  assert.ok(ui.includes('تقديري') && ui.includes('Open-Meteo Marine'), "identify estimated model source");
  assert.ok(ui.includes('PyFES') && ui.includes('Open-Meteo Marine'), "do not imply an undelivered PyFES service");
  assert.ok(!ui.includes('<details className="mt-1'), "hide expanded source paragraphs; keep one compact line");
  assert.ok(ui.includes("moonRiseSet(place.lat, place.lon, now, bundle.timezone)"), "calculate moon events in selected city day");
  assert.ok(!ui.includes('time="—" sub={lang === "ar" ? "غير متاح"'),
    "do not deliberately hide real modelled sea-level extrema");
});

test("large map gestures retire stale ECMWF next-hour reads even while requested hour loads", () => {
  const engine = read("project/src/weather/modelField.ts");
  const move = engine.split("const onMove = () => {")[1]?.split("const onMoveEnd = () => {")[0] ?? "";
  assert.ok(move.includes("significantSpatialMove(origin,"));
  assert.ok(move.includes("if (step !== this.base) this.discardFrame(step);"));
  assert.ok(!move.includes("!this.frames.get(this.base)?.ready"),
    "old guard kept wrong-area future-hour decodes active across global jumps");
  assert.ok(move.includes("cancelledSpeculation = true"),
    "cancel once, not on every pointer move");
});

test("keyless Open Waters is restricted to verified nearby tide stations, with fallback and attribution", () => {
  const client=read("project/src/weather/openWatersTideClient.ts");
  const ui=read("project/src/components/weather/SkyCards.tsx");
  assert.ok(client.includes("OPEN_WATERS_STATION_MAX_KM=30"));
  assert.ok(client.includes("commercial_use!==true"));
  assert.ok(client.includes('ROOT="https://api.openwaters.io/tides"'));
  assert.ok(ui.includes("fetchOpenWatersTide(place.lat, place.lon"));
  assert.ok(ui.includes('station.attribution'));
  assert.ok(ui.includes("PyFES") && ui.includes("Open-Meteo Marine"));
  assert.ok(ui.includes("astronomicalTide !== null"));
});

test("continent-scale map pans use actual world weather rather than crushing on-device ECMWF workers",()=>{
 const model=read("project/src/weather/modelField.ts");
 const screen=read("project/src/components/weather/MapScreen.tsx");
 assert.ok(model.includes("decideSpatialViewport({"));
 assert.ok(model.includes("if (!this.visible || !this.spatialBudget.allow) return;"));
 assert.ok(model.includes("this.viewportRenderer?.clear();"));
 assert.ok(model.includes("if (zoomChanged || policyChanged) {"), "zoom changes must invalidate source grids");
 assert.ok(model.includes("if (cancelledSpeculation) {"), "large same-zoom moves are a separate case");
 assert.ok(!model.includes("requested?.invalidateZoom?.(zoom, true)"),
   "never force opacity=0 on the same ECMWF hour and unchanged zoom");
 assert.ok(model.includes("this.sameZoomPanPreserved++") &&
           model.includes("canHoldCertifiedSpatialViewport("),
   "keep georeferenced genuine tiles visible during overlapping same-zoom refresh");
 assert.ok(model.includes("if (step !== this.base) this.discardFrame(step);"),
   "retire obsolete forecast hours without remounting the current one");
 assert.ok(model.includes("cancelledSpeculation = significantSpatialMove(origin,"),
   "quick flings must be checked at the final camera position, not sampled move only");
 assert.ok(model.includes("if (this.visible) this.pump();"),
   "new requested model hour must actually mount and load");
 assert.ok(screen.includes("satelliteHandoffDecision({") &&
   screen.includes("map.on(\"zoomend\", onSatelliteZoomEnd)"),
   "world-scale satellite source cannot disappear until correct replacement imagery loads");
 assert.ok(screen.includes("if (!engine.hasSourceRain()) rainPlaybackQuickRef.current?.()"));
});

test("ECMWF source compositing follows exact valid-time weights; never retain ghost old hours",()=>{
 const model=read("project/src/weather/modelField.ts");
 const temporal=read("project/src/weather/modelFrameTimeline.ts");
 assert.ok(model.includes("const value = goal;"));
 assert.ok(!model.includes("cur + (goal - cur) * 0.28"),
   "secondary opacity easing displayed old model hour 13 after the clock reached hour 14");
 assert.ok(temporal.includes("goals.set(requested, 1 - t)") &&
           temporal.includes("goals.set(requested + 1, t)"));
});

test("ready ECMWF source always certifies the CURRENT complete three-layer viewport before exposing it", () => {
  const model=read("project/src/weather/modelField.ts");
  const policy=read("project/src/weather/modelTileReadiness.ts");
  assert.ok(model.includes("const coverageCertified = coverage.every(item => item.complete)"),
    "the previous region being ready cannot certify the new viewport");
  assert.ok(model.includes("currentLeafletCoverage(layer, map.getZoom(), certifiedTiles[index]!, viewportOf(layer))"),
    "all expected screen cells must have real tileload evidence, not just existing cached tiles");
  assert.ok(model.includes("frame.tileCounts, coverageCertified)"));
  assert.ok(policy.includes("if (!currentCoverageCertified || errored.size > 0) return false"),
    "avoid half-screen weather tiles from prior viewport cache");
  assert.ok(model.includes("if (!this.loading.has(step))"),
    "panning a completed model hour must gate time playback until new tiles finish");
  assert.ok(!model.includes("}, 85);"),
    "hidden tiles must be revealed before the source switches to ECMWF");
});

test("ECMWF source selection rejects CSS-hidden tiles even when Leaflet emits loaded events",()=>{
 const source=read("project/src/weather/modelField.ts");
 const proof=read("project/src/weather/spatialLeafletCoverage.ts");
 const UI=read("project/src/components/weather/MapScreen.tsx");
 assert.ok(source.includes("frame.tileGates.every(gate => gate.pending === 0)"),
   "the three-layer barrier must be released before exposing ECMWF");
 assert.ok(source.includes("coverage.every(item => item.complete)"),
   "all viewport field layers must have visible, certified tiles");
 assert.ok(proof.includes('tile.el?.style?.visibility === "hidden"'),
   "a CSS-staged canvas cannot satisfy ready");
 assert.ok(UI.includes("weatherDiagnostics.currentTileCoverage.map"),
   "on-device diagnostics must expose the viewport, not only historical tile counts");
});

test("richer Home rain remains a single bounded lightweight canvas and never fabricates weather", () => {
  const sky = read("project/src/components/weather/SkyBackdrop.tsx");
  const rain = read("project/src/weather/heroRainStreaks.ts");
  assert.ok(sky.includes('heroRainStreaks(code, plan.coverage, wind)'), "only WMO-driven rain");
  assert.ok(sky.includes('if (plan.precipitation === "snow")'), "original snow remains");
  assert.ok(sky.includes('ctx.lineCap = "round"'), "smooth variable-length rain streaks");
  assert.ok(rain.includes('Math.min(64, Math.round('), "bounded particle count");
  assert.ok(sky.includes('timer = window.setTimeout(() =>'), "keep existing low-frame-rate scheduler");
  assert.ok(sky.includes('observer?.disconnect()'), "remove observer after Home unmount");
});

test("map Home idle warmup shares real ECMWF metadata with the next map attach", () => {
 const app=read("project/src/components/weather/WeatherApp.tsx");
 const model=read("project/src/weather/modelField.ts");
 const warm=read("project/src/weather/spatialMetadataWarmup.ts");
 assert.ok(app.includes("void loadMapScreen().catch(() => undefined)"));
 assert.ok(app.includes('prefs.dataSaver') && app.includes('document.hidden'));
 assert.ok(app.includes("warmSpatialMetadata()"));
 assert.ok(model.includes("this.ready = readSpatialMetadata()"));
 assert.ok(model.includes("modelVariablesReady(json.variables)"), "do not accept incomplete ECMWF variables");
 assert.ok(model.includes("pinSpatialRun(json)"), "preserve source run integrity");
 assert.ok(warm.includes("12_000") && warm.includes("45_000"), "bounded timeout and age");
 assert.ok(!warm.includes("localStorage") && !warm.includes("sessionStorage"), "no stale weather on disk");
});

test("clock changes are pushed to visible label on authentic ECMWF hour swap", () => {
  const map=read("project/src/components/weather/MapScreen.tsx");
  const model=read("project/src/weather/modelField.ts");
  assert.ok(map.includes("modelRef.current.onClockFrameChanged = refreshSourceClock;"),
    "new source-hour rendering must notify UI even without another playback tick");
  assert.ok(map.includes("const liveClock = timeline !== null ? modelRef.current?.getMapClock(timeline)"),
    "copy diagnostics must sample a fresh source-backed clock");
  assert.ok(map.includes("mapLabelUtc: liveClock && Number.isFinite(liveClock.timeMs)"),
    "do not copy stale previously memoized clock state");
  assert.ok(model.includes("if (dominant !== this.lastClockFrame)"), "clock update is not 20Hz");
  assert.ok(model.includes("this.onClockFrameChanged?.()"), "clock refresh is delivered");
});
