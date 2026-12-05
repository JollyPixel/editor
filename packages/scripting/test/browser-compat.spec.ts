// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import { build } from "rolldown";

// CONSTANTS
const kSrcDir = path.join(import.meta.dirname, "..", "src");
const kEntryPoints = ["index.ts", "three.ts"];

describe("scripting browser compatibility", () => {
  for (const entryPoint of kEntryPoints) {
    test(`bundles '${entryPoint}' for a browser without Node.js builtins or ts-morph`, async() => {
      const { output } = await build({
        input: path.join(kSrcDir, entryPoint),
        platform: "browser",
        write: false,
        onLog(
          _level,
          log,
          handler
        ) {
          if (log.code === "UNRESOLVED_IMPORT") {
            handler("error", log);
          }
        }
      });

      assert.deepEqual(
        output
          .flatMap((file) => (file.type === "chunk" ? file.moduleIds : []))
          .filter((moduleId) => moduleId.includes("ts-morph")),
        []
      );
    });
  }
});
