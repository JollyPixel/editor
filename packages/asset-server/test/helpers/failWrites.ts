// Import Node.js Dependencies
import { mock } from "node:test";

// Import Third-party Dependencies
import type { AssetSource } from "@jolly-pixel/asset-source";

export function failWrites(
  source: AssetSource,
  failing: string
) {
  const write = source.write.bind(source);

  return mock.method(
    source,
    "write",
    (path: string, data: Uint8Array) => (path === failing ?
      Promise.reject(new Error("disk full")) :
      write(path, data))
  ).mock;
}
