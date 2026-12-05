// Import Node.js Dependencies
import path from "node:path";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { build } from "rolldown";

// CONSTANTS
const kSrcDir = path.join(import.meta.dirname, "..", "src");
const kEntryPoints = [
  path.join(kSrcDir, "index.ts"),
  path.join(kSrcDir, "client", "index.ts")
];

describe("Asset back-end browser compatibility", () => {
  for (const entryPoint of kEntryPoints) {
    const entryName = path.relative(kSrcDir, entryPoint);

    it(`should bundle '${entryName}' for a browser target with no Node.js builtins`, async() => {
      await build({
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
    });
  }
});
