// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { build } from "vite";

// Import Internal Dependencies
import {
  createEditorPreferencesPlugin,
  writeEditorPreferences
} from "#src/node.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";

async function writeEditor(
  root: string,
  preferences: string
): Promise<void> {
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(path.join(root, "src", "preferences.ts"), preferences);
}

async function readPreferences(
  file: string
): Promise<unknown> {
  return JSON.parse(await fs.readFile(file, "utf8"));
}

describe("createEditorPreferencesPlugin", () => {
  test("emits the declared and shared scopes of src/preferences.ts as preferences.json", async() => {
    await using directory = await tempDirectory();
    const root = directory.root;
    await writeEditor(
      root,
      "export default { name: \"grid\" };\n" +
      "export const shared = [{ name: \"palette\" }];\n"
    );
    await fs.writeFile(path.join(root, "index.html"), "<p>editor</p>");

    const outDir = path.join(root, "out");
    await build({
      root,
      configFile: false,
      logLevel: "silent",
      build: {
        outDir
      },
      plugins: [createEditorPreferencesPlugin()]
    });

    assert.deepEqual(await readPreferences(path.join(outDir, "preferences.json")), {
      preferences: [{ name: "grid" }],
      sharedPreferences: [{ name: "palette" }]
    });
  });
});

describe("writeEditorPreferences", () => {
  test("writes dist/preferences.json, with no shared scope when the module exports none", async() => {
    await using directory = await tempDirectory();
    await writeEditor(
      directory.root,
      "export default [{ name: \"grid\" }, { name: \"grid-keybindings\" }];\n"
    );

    await writeEditorPreferences(directory.root);

    assert.deepEqual(
      await readPreferences(path.join(directory.root, "dist", "preferences.json")),
      {
        preferences: [{ name: "grid" }, { name: "grid-keybindings" }],
        sharedPreferences: []
      }
    );
  });
});
