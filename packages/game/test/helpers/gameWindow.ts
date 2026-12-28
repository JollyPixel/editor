export function postFromGame(
  data: unknown,
  source: MessageEventSource | null = window,
  origin = location.origin
): void {
  window.dispatchEvent(new MessageEvent("message", {
    data,
    origin,
    source
  }));
}
