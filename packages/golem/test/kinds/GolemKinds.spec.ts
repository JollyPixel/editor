// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { GolemKinds } from "#src/kinds/GolemKinds.ts";
import { UnsupportedKindError } from "#src/kinds/errors/UnsupportedKindError.ts";

// CONSTANTS
const kEntries = {
  local: "export const GOLEM_KINDS = [{ kind: \"local\", schema: {}, intents: {}, open() {} }];",
  broken: "throw new Error(\"broken kind package\");",
  bare: "export const GOLEM_KINDS = [{ kind: \"bare\" }];",
  plain: null
};

test("GolemKinds.load imports the project's kind packages, keeping why one is unsupported", async(t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "golem-kinds-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const [name, entry] of Object.entries(kEntries)) {
    await fs.mkdir(path.join(root, name));
    await fs.writeFile(path.join(root, name, "golem.js"), entry ?? "");
    await fs.writeFile(path.join(root, name, "package.json"), JSON.stringify({
      name,
      type: "module",
      exports: { "./golem": "./golem.js" },
      jollypixel: entry === null ? {} : { golem: "./golem" }
    }));
  }
  const names = [...Object.keys(kEntries).map((name) => `./${name}`), path.join(root, "local")];

  const kinds = await GolemKinds.load(names.map((name) => {
    return {
      name,
      kinds: [path.isAbsolute(name) ? "absolute" : name.slice(2)],
      configurable: false,
      sceneComponents: []
    };
  }), root);

  assert.deepEqual(kinds.names(), ["local"]);
  assert.deepEqual([kinds.has("local"), kinds.has("broken")], [true, false]);
  for (const [kind, cause] of [
    ["broken", /broken kind package/],
    ["bare", /does not export "GOLEM_KINDS"/],
    ["absolute", /neither a package name nor a path relative/],
    ["plain", /^undefined$/]
  ] as const) {
    assert.throws(() => kinds.contribution(kind), (error) => {
      assert.ok(error instanceof UnsupportedKindError);
      assert.match(String(error.cause), cause, kind);

      return true;
    });
  }
});
