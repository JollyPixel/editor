export function listenUntil<TListener>(
  listeners: Set<TListener>,
  listener: TListener,
  signal: AbortSignal
): boolean {
  if (signal.aborted) {
    return false;
  }

  listeners.add(listener);
  signal.addEventListener("abort", () => listeners.delete(listener), {
    once: true
  });

  return true;
}
