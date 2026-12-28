export function postFromGame(
  data: unknown,
  source: unknown,
  origin = location.origin
): void {
  window.dispatchEvent(new MessageEvent("message", {
    data,
    origin,
    source: source as MessageEventSource
  }));
}
