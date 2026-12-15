// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import {
  browserBundleInputs,
  KIND_HANDLER_INPUT
} from "@jolly-pixel/asset.common/testing";

// CONSTANTS
const kSources = path.join(import.meta.dirname, "..", "src");

describe("Terrain browser compatibility", () => {
  for (const entry of ["network/client.ts", "runtime/index.ts"]) {
    it(`bundles ${entry} without kind handler code`, async() => {
      assert.deepEqual(
        await browserBundleInputs(path.join(kSources, entry), KIND_HANDLER_INPUT),
        []
      );
    });
  }
});
