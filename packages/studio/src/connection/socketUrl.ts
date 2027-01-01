// Import Third-party Dependencies
import { GUEST_PARAM } from "@jolly-pixel/accounts";
import { DEFAULT_WEBSOCKET_PATH } from "@jolly-pixel/network";

export function socketUrl(
  options: { guest?: boolean; } = {}
): URL {
  const url = new URL(`.${DEFAULT_WEBSOCKET_PATH}`, document.baseURI);
  if (options.guest) {
    url.searchParams.set(GUEST_PARAM, "");
  }

  return url;
}
