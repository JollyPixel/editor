// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { build } from "rolldown";

// CONSTANTS
const kEntryPoint = path.join(
  import.meta.dirname,
  "..",
  "src",
  "network",
  "client.ts"
);

describe("font client browser compatibility", () => {
  test("bundles the client entry without server packages or the font parser", async() => {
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
          moduleId.includes("event-store") ||
          moduleId.includes("opentype")
        )),
      []
    );
  });
});
