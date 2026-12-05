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
const kSrcDir = path.join(import.meta.dirname, "..", "src");

async function bundledModuleIds(
  entryPoint: string
): Promise<string[]> {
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

  return output.flatMap((file) => (file.type === "chunk" ? file.moduleIds : []));
}

describe("sound browser compatibility", () => {
  test("bundles the kind package without the Node.js encoders", async() => {
    const moduleIds = await bundledModuleIds("index.ts");

    assert.deepEqual(
      moduleIds.filter((moduleId) => (
        moduleId.includes("@mediabunny/server") ||
        moduleId.includes("node-av")
      )),
      []
    );
  });

  test("bundles the client entry without mediabunny", async() => {
    const moduleIds = await bundledModuleIds(path.join("network", "client.ts"));

    assert.deepEqual(
      moduleIds.filter((moduleId) => moduleId.includes("mediabunny")),
      []
    );
  });
});
