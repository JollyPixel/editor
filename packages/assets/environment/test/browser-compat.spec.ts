// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Third-party Dependencies
import {
  browserBundleInputs,
  KIND_HANDLER_INPUT
} from "@jolly-pixel/asset.common/testing";

// CONSTANTS
const kEntryPoint = path.join(import.meta.dirname, "../src/network/client.ts");

test("the client entry bundles for browsers without kind handler code or command schemas", async() => {
  assert.deepEqual(
    await browserBundleInputs(kEntryPoint, KIND_HANDLER_INPUT, /EnvironmentCommand\.schema/),
    []
  );
});
