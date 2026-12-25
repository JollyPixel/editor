// Import Node.js Dependencies
import { test } from "node:test";
import path from "node:path";

// Import Third-party Dependencies
import { assertDeclaresSceneComponents } from "@jolly-pixel/asset.common/testing";

// Import Internal Dependencies
import { RUNTIME_COMPONENTS } from "#src/runtime/index.ts";

test("RUNTIME_COMPONENTS matches the scene components the package declares", () => {
  assertDeclaresSceneComponents(path.join(import.meta.dirname, "..", ".."), RUNTIME_COMPONENTS);
});
