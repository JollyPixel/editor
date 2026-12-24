// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Third-party Dependencies
import {
  assertDeclaresSceneComponents,
  browserBundleInputs
} from "@jolly-pixel/asset.common/testing";

// Import Internal Dependencies
import { RUNTIME_COMPONENTS } from "#src/runtime/index.ts";

// CONSTANTS
const kPackageDir = path.join(import.meta.dirname, "..");

test("bundles for browsers without the Node.js encoders, and the client without mediabunny", async() => {
  const [kind, client] = await Promise.all(["index.ts", "network/client.ts"].map(
    (entry) => browserBundleInputs(path.join(kPackageDir, "src", entry), /mediabunny|node-av/)
  ));

  assert.ok(kind.length > 0);
  assert.deepEqual(kind.filter((id) => /@mediabunny[/\\+]server|node-av/.test(id)), []);
  assert.deepEqual(client, []);
});

test("package.json declares the scene components of the runtime", () => {
  assertDeclaresSceneComponents(kPackageDir, RUNTIME_COMPONENTS);
});
