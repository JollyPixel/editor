// Import Node.js Dependencies
import { createHash } from "node:crypto";

// CONSTANTS
const kPartitionHashLength = 16;

export const LOCAL_PARTITION = "persist:local";

export function remotePartition(
  origin: string
): string {
  const hash = createHash("sha256")
    .update(origin)
    .digest("hex")
    .slice(0, kPartitionHashLength);

  return `persist:remote-${hash}`;
}
