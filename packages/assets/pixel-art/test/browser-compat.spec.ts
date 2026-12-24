// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

// Import Third-party Dependencies
import { build } from "rolldown";

// CONSTANTS
const kEntryPoint = path.join(import.meta.dirname, "..", "src", "network", "client.ts");

test("the client entry bundles for a browser without Node.js builtins or server packages", async() => {
  const { output } = await build({
    input: kEntryPoint,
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
  assert.ok(moduleIds.includes(kEntryPoint));
  assert.deepEqual(moduleIds.filter((id) => /asset-server|event-store/.test(id)), []);
});
