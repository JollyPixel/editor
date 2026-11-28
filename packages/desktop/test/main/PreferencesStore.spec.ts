// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, it, type TestContext } from "node:test";

// Import Internal Dependencies
import { PreferencesStoreError } from "../../src/main/errors/PreferencesStoreError.ts";
import { PreferencesStore } from "../../src/main/PreferencesStore.ts";
import { tempDir } from "../helpers/tempDir.ts";

async function preferencesFile(
  t: TestContext
): Promise<string> {
  return path.join(await tempDir(t, "desktop-preferences-"), "preferences.json");
}

describe("PreferencesStore", () => {
  it("reads nothing before the first write", async(t) => {
    const store = new PreferencesStore(await preferencesFile(t));

    assert.deepEqual(await store.read(), {});
  });

  it("keeps every scope's latest overrides across a restart", async(t) => {
    const file = await preferencesFile(t);
    const store = new PreferencesStore(file);

    await store.write("studio", { theme: "dark" });
    await store.write("scene", { grid: false });
    await store.write("studio", { theme: "light" });

    assert.deepEqual(await new PreferencesStore(file).read(), {
      studio: { theme: "light" },
      scene: { grid: false }
    });
  });

  it("refuses a file that holds no preferences", async(t) => {
    const file = await preferencesFile(t);
    await fs.writeFile(file, "{ \"scopes\": [] }");
    const store = new PreferencesStore(file);

    await assert.rejects(store.read(), PreferencesStoreError);
    await assert.rejects(
      store.write("studio", { theme: "dark" }),
      PreferencesStoreError
    );
    assert.equal(await fs.readFile(file, "utf8"), "{ \"scopes\": [] }");
  });
});
