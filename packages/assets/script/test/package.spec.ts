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

test("the client entry bundles for browsers without server packages or ts-morph", async() => {
  const entryPoint = path.join(kPackageDir, "src/network/client.ts");

  assert.deepEqual(await browserBundleInputs(entryPoint, /asset-server|event-store|ts-morph/), []);
});

test("package.json declares the scene components of the runtime", () => {
  assertDeclaresSceneComponents(kPackageDir, RUNTIME_COMPONENTS);
});
