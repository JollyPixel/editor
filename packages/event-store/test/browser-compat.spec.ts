// Import Node.js Dependencies
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

// CONSTANTS
const kSrcDir = path.join(import.meta.dirname, "..", "src");
const kStaticSpecifier = /^\s*(?:import|export)\s+(?!type\s)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gm;

test("the entrypoint eagerly imports neither a node: builtin nor the sqlite persistence", () => {
  const files = new Set([path.join(kSrcDir, "index.ts")]);
  const packages = new Set<string>();
  for (const file of files) {
    for (const [, specifier] of readFileSync(file, "utf8").matchAll(kStaticSpecifier)) {
      if (specifier.startsWith(".")) {
        files.add(path.resolve(path.dirname(file), specifier));
      }
      else {
        packages.add(specifier);
      }
    }
  }

  assert.deepEqual(
    [...packages].sort(),
    ["@openally/emitt", "@openally/result", "idb", "zod/mini"]
  );
  assert.ok(files.has(path.join(kSrcDir, "persistence", "memory", "log.ts")));
  assert.deepEqual(
    [...files].filter((file) => path.relative(kSrcDir, file).includes("sqlite")),
    []
  );
});
