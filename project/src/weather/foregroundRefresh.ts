/** Keep periodic network work in the foreground and never overlap it.
 * An already-running native request cannot be cancelled by a JS timer;
 * it retains its own transport deadline and is allowed to settle.
 */
export function foregroundRefresh(
  intervalMs: number,
  task: () => Promise<unknown>,
  visibility: Pick<Document, "hidden" | "addEventListener" | "removeEventListener"> = document,
): () => void {
  let timer: ReturnType<typeof setInterval> | undefined;
  let running = false;
  let disposed = false;
  const tick = async () => {
    if (disposed || visibility.hidden || running) return;
    running = true;
    try { await task(); } catch { /* periodic refresh must not leak a rejection */ }
    finally { running = false; }
  };
  const sync = () => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    if (!disposed && !visibility.hidden) timer = setInterval(() => { void tick(); }, intervalMs);
  };
  visibility.addEventListener("visibilitychange", sync);
  sync();
  return () => {
    disposed = true;
    if (timer !== undefined) clearInterval(timer);
    visibility.removeEventListener("visibilitychange", sync);
  };
}
