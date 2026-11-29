// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Third-party Dependencies
import {
  build,
  type Rolldown
} from "vite";

// Import Internal Dependencies
import { WORKSPACE_STUDIO } from "../../node/workspace.ts";

// CONSTANTS
const kStudioRoot = WORKSPACE_STUDIO.root;
const kForbiddenModules = /\/(node_modules\/three|engine\/(dist|src)\/components)\//;

describe("EditorFrames bundle", () => {
  test("leaves three.js and engine components out of the shell", async() => {
    const result = await build({
      configFile: false,
      logLevel: "silent",
      root: kStudioRoot,
      build: {
        write: false,
        minify: false,
        rolldownOptions: {
          input: path.join(kStudioRoot, "src", "tabs", "EditorFrames.ts"),
          preserveEntrySignatures: "strict"
        }
      }
    }) as Rolldown.RolldownOutput;
    const moduleIds = result.output.flatMap(
      (file) => (file.type === "chunk" ? file.moduleIds : [])
    );

    assert.deepStrictEqual(
      moduleIds.filter((id) => kForbiddenModules.test(id)),
      []
    );
  });
});
