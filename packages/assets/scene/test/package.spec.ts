// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Third-party Dependencies
import {
  assertDeclaresSceneComponents,
  browserBundleInputs,
  KIND_HANDLER_INPUT
} from "@jolly-pixel/asset.common/testing";

// Import Internal Dependencies
import { RUNTIME_COMPONENTS } from "#src/runtime/index.ts";

// CONSTANTS
const kPackageDir = path.join(import.meta.dirname, "..");

test("the client entry bundles for browsers without kind handler code or zod", async() => {
  const entryPoint = path.join(kPackageDir, "src/network/client.ts");

  assert.deepEqual(await browserBundleInputs(entryPoint, KIND_HANDLER_INPUT, /[/\\]zod[/\\]/), []);
});

test("package.json declares the scene components of the runtime, and RigidBody needs physics", () => {
  assertDeclaresSceneComponents(kPackageDir, RUNTIME_COMPONENTS);
  assert.deepEqual(Object.keys(RUNTIME_COMPONENTS.usesPhysics ?? {}), ["RigidBody"]);
});
