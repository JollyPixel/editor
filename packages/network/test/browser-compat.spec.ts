// Import Node.js Dependencies
import assert from "node:assert";
import path from "node:path";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { build } from "rolldown";

// CONSTANTS
const kNetworkSrcDir = path.join(import.meta.dirname, "..", "src");
const kEntryPoints = [
  path.join(kNetworkSrcDir, "client", "index.ts"),
  path.join(kNetworkSrcDir, "index.ts")
];
const kNodeOnlyPaths = [
  "server/auth/password",
  "server/auth/providers/PasswordAuthentication",
  "server/extension/worker/",
  "protocol/runtime/node",
  "ata-validator"
];

describe("Network browser compatibility", () => {
  for (const entryPoint of kEntryPoints) {
    const entryName = path.relative(kNetworkSrcDir, entryPoint);

    it(`should bundle '${entryName}' for a browser target with no Node.js builtins`, async() => {
      const { output } = await build({
        input: entryPoint,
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

      assert.deepEqual(
        moduleIds.filter((moduleId) => kNodeOnlyPaths.some(
          (nodeOnlyPath) => moduleId.replaceAll("\\", "/").includes(nodeOnlyPath)
        )),
        []
      );
    });
  }
});
