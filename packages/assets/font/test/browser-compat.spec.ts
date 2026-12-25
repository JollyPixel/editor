// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Third-party Dependencies
import { browserBundleInputs } from "@jolly-pixel/asset.common/testing";

// CONSTANTS
const kSourceDir = path.join(import.meta.dirname, "../src");
const kServerInput = /asset-server|event-store|opentype/;

test("the client entry bundles for browsers without server packages or the font parser", async() => {
  assert.deepEqual(
    await browserBundleInputs(path.join(kSourceDir, "network/client.ts"), kServerInput),
    []
  );
  assert.notDeepEqual(
    await browserBundleInputs(path.join(kSourceDir, "index.ts"), kServerInput),
    []
  );
});
