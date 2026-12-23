// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { build } from "vite";

// Import Internal Dependencies
import {
  createEditorPreferencesPlugin,
  writeEditorPreferences
} from "#src/node.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";

describe("editor preferences", () => {
  test("the plugin emits the declared and shared scopes of src/preferences.ts", async() => {
    await using directory = await tempDirectory();
    await directory.write(
      "src/preferences.ts",
      "export default { name: \"grid\" };\n" +
      "export const shared = [{ name: \"palette\" }];\n"
    );
    await directory.write("index.html", "<p>editor</p>");

    await build({
      root: directory.root,
      configFile: false,
      logLevel: "silent",
      build: {
        outDir: directory.path("out")
      },
      plugins: [createEditorPreferencesPlugin()]
    });

    assert.deepEqual(JSON.parse(await directory.read("out/preferences.json")), {
      preferences: [{ name: "grid" }],
      sharedPreferences: [{ name: "palette" }]
    });
  });

  test("writeEditorPreferences writes to dist, with no shared scope when none is exported", async() => {
    await using directory = await tempDirectory();
    await directory.write(
      "src/preferences.ts",
      "export default [{ name: \"grid\" }, { name: \"grid-keybindings\" }];\n"
    );

    await writeEditorPreferences(directory.root);

    assert.deepEqual(JSON.parse(await directory.read("dist/preferences.json")), {
      preferences: [{ name: "grid" }, { name: "grid-keybindings" }],
      sharedPreferences: []
    });
  });
});
