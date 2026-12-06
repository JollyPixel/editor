// Import Internal Dependencies
import type { NextPath } from "./signin/NextPath.ts";

// CONSTANTS
export const GATE_URL_PATH = "/_gate/";
export const GATE_ROUTES = {
  landing: GATE_URL_PATH,
  asset: `${GATE_URL_PATH}assets/:name`,
  local: `${GATE_URL_PATH}local`,
  start: providerPath(":provider", "start"),
  callback: providerPath(":provider", "callback"),
  username: `${GATE_URL_PATH}username`
} as const;

export type ProviderStep = "start" | "callback";

export function providerPath(
  providerId: string,
  step: ProviderStep
): string {
  return `${GATE_URL_PATH}${providerId}/${step}`;
}

export function providerCallbackUrl(
  publicUrl: URL,
  providerId: string
): string {
  return new URL(providerPath(providerId, "callback"), publicUrl).href;
}

export function withNext(
  path: string,
  next: NextPath
): string {
  return `${path}?next=${encodeURIComponent(next.value)}`;
}
