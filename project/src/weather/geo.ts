type Fix = { lat: number; lon: number; accuracy: number; timestamp: number };

function nativePlatform(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function ensurePermission(): Promise<void> {
  if (!nativePlatform()) return;
  try {
    const { Geolocation } = await import("@capacitor/geolocation");
    const perm = await Geolocation.checkPermissions();
    const granted = perm.location === "granted" || perm.coarseLocation === "granted";
    if (!granted) await Geolocation.requestPermissions();
  } catch {
    /* المتصفح يطلب الإذن من getCurrentPosition */
  }
}

async function readFix(high: boolean, timeout: number, maximumAge: number): Promise<Fix> {
  const work = (async () => {
    if (nativePlatform()) {
      const { Geolocation } = await import("@capacitor/geolocation");
      const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: high, timeout, maximumAge });
      return { lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy ?? (high ? 25 : 1500), timestamp: pos.timestamp };
    }
    if (!navigator.geolocation) throw new Error("no-geo");
    return new Promise<Fix>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy ?? (high ? 25 : 1500), timestamp: pos.timestamp }),
        (err) => reject(err),
        { enableHighAccuracy: high, timeout, maximumAge },
      );
    });
  })();
  return withTimeout(work, timeout + 600);
}

/** قراءة شبكة سريعة ثم تصحيح GPS. onFix يُستدعى كلما تحسّنت الدقة، حتى بعد أول نتيجة. */
export async function readBestPosition(onFix: (fix: Fix) => void, coarseGraceMs = 0): Promise<Fix | null> {
  await ensurePermission();
  let best: Fix | null = null;
  let acceptedFreshRequest = false;
  let deferred: ReturnType<typeof setTimeout> | undefined;
  const publish = () => {
    clearTimeout(deferred);
    deferred = undefined;
    if (best) onFix(best);
  };
  const take = (fix: Fix, freshRequest: boolean) => {
    if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lon)) return;
    if (Math.abs(fix.lat) > 90 || Math.abs(fix.lon) > 180) return;
    if (best) {
      if (fix.timestamp < best.timestamp) return;
      const moved = Math.hypot(
        (fix.lat - best.lat) * 111_000,
        (fix.lon - best.lon) * 111_000 * Math.cos(fix.lat * Math.PI / 180),
      );
      const replacesCachedFix = freshRequest && !acceptedFreshRequest && fix.timestamp > best.timestamp
        && fix.accuracy <= Math.max(1_000, best.accuracy + 15)
        && moved > Math.max(30, best.accuracy + fix.accuracy);
      if (fix.accuracy >= best.accuracy - 15 && !replacesCachedFix) return;
    }
    best = fix;
    acceptedFreshRequest = freshRequest;
    if (!freshRequest && coarseGraceMs > 0) {
      deferred = setTimeout(publish, coarseGraceMs);
    } else {
      publish();
    }
  };
  const coarse = readFix(false, 2800, 30_000).then((fix) => take(fix, false)).catch(() => undefined);
  const fine = readFix(true, 12000, 0).then((fix) => take(fix, true)).catch(() => undefined);
  // Keep both fixes owned by the operation until their callbacks finish.
  await Promise.all([coarse, fine]);
  if (deferred !== undefined) publish();
  return best;
}
