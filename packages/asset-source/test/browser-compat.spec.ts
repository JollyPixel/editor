// Import Node.js Dependencies
import path from "node:path";
import { test } from "node:test";

// Import Third-party Dependencies
import { build } from "rolldown";

test("the root entry bundles for a browser with no Node.js builtins", async() => {
  await build({
    input: path.join(import.meta.dirname, "..", "src", "index.ts"),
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
