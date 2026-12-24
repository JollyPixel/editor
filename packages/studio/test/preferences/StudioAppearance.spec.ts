// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PageAppearance } from "@jolly-pixel/editor.host";
import { Preferences } from "@jolly-pixel/preferences";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  APPEARANCE_HINT_STORAGE_KEY,
  StudioAppearance
} from "../../src/preferences/StudioAppearance.ts";

function studioAppearance(
  stored: string
) {
  document.body.replaceChildren(document.createElement("jolly-scope"));
  const hint = new MemoryStorageAdapter();
  hint.set(APPEARANCE_HINT_STORAGE_KEY, stored);
  const page = new PageAppearance(document);

  return {
    page,
    hinted: () => JSON.parse(hint.get(APPEARANCE_HINT_STORAGE_KEY) ?? "null"),
    appearance: new StudioAppearance({ page, hint })
  };
}

afterEach(() => document.body.replaceChildren());

describe("StudioAppearance", () => {
  test("paints the last applied appearance before the account loads, and keeps what is set", () => {
    const { page, hinted, appearance } = studioAppearance(
      "{\"theme\":\"dark\",\"density\":\"compact\"}"
    );

    assert.deepEqual(page.toJSON(), { theme: "dark", density: "compact" });
    appearance.density = "comfortable";
    assert.deepEqual(hinted(), { theme: "dark", density: "comfortable" });
  });

  test("writes changes to the account and follows its values", () => {
    const { page, hinted, appearance } = studioAppearance("{unreadable");
    const preferences = new Preferences({
      overrides: [["studio", { density: "comfortable" }]]
    });

    appearance.follow(preferences);
    appearance.theme = "light";

    const applied = { theme: "light", density: "comfortable" };
    assert.deepEqual(preferences.overrides("studio"), applied);
    assert.deepEqual(page.toJSON(), applied);
    assert.deepEqual([appearance.theme, appearance.density], ["light", "comfortable"]);
    assert.deepEqual(hinted(), applied);
  });
});
