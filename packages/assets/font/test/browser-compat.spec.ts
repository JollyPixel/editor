// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Third-party Dependencies
import { build } from "rolldown";

test("the client entry bundles for browsers without server packages or the font parser", async() => {
  const { output } = await build({
    input: path.join(import.meta.dirname, "../src/network/client.ts"),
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

  assert.ok(moduleIds.some((moduleId) => moduleId.includes("FontDocument")));
  assert.deepEqual(
    moduleIds.filter((moduleId) => /asset-server|event-store|opentype/.test(moduleId)),
    []
  );
});
