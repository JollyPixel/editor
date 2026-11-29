// Import Node.js Dependencies
import { createHash } from "node:crypto";

// CONSTANTS
const kExternalProtocols = new Set(["http:", "https:", "mailto:"]);
const kPartitionHashLength = 16;

export const LOCAL_PARTITION = "persist:local";

export type Navigation = "inside" | "external" | "refused";

export function navigation(
  origin: string,
  target: string
): Navigation {
  if (!URL.canParse(target)) {
    return "refused";
  }

  const url = new URL(target);
  if (url.origin === origin) {
    return "inside";
  }

  return kExternalProtocols.has(url.protocol) ? "external" : "refused";
}

export function remotePartition(
  origin: string
): string {
  const hash = createHash("sha256")
    .update(origin)
    .digest("hex")
    .slice(0, kPartitionHashLength);

  return `persist:remote-${hash}`;
}
