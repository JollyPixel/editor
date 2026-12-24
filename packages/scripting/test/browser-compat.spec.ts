// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

// Import Third-party Dependencies
import { build } from "rolldown";

// CONSTANTS
const kSrcDir = path.join(import.meta.dirname, "..", "src");

test("the entrypoints bundle for a browser without Node.js builtins or ts-morph", async() => {
  const { output } = await build({
    input: ["index.ts", "three.ts"].map((entryPoint) => path.join(kSrcDir, entryPoint)),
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

  const moduleIds = output.flatMap((file) => (file.type === "chunk" ? file.moduleIds : []));
  assert.deepEqual(moduleIds.filter((moduleId) => moduleId.includes("ts-morph")), []);
});
