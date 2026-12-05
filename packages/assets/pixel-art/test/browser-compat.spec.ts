// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { build } from "rolldown";

// CONSTANTS
const kSrcDir = path.join(import.meta.dirname, "..", "src");
const kEntryPoint = path.join(kSrcDir, "network", "client.ts");

describe("Pixel collaboration browser compatibility", () => {
  it("bundles the client entry without Node.js builtins or server packages", async() => {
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

    assert.deepEqual(
      output
        .flatMap((file) => (file.type === "chunk" ? file.moduleIds : []))
        .filter((moduleId) => (
          moduleId.includes("asset-server") ||
          moduleId.includes("event-store")
        )),
      []
    );
  });
});
