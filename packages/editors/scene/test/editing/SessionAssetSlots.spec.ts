// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetReference,
  AssetType,
  type AssetReferenceData
} from "@jolly-pixel/asset";
import { DependencyIndex } from "@jolly-pixel/asset-server/client";
import { FONT_ASSET } from "@jolly-pixel/asset.font/client";
import type { AssetPickOptions, EditorSession } from "@jolly-pixel/editor.host";

// Import Internal Dependencies
import { SessionAssetSlots } from "#src/editing/SessionAssetSlots.ts";

// CONSTANTS
const kFont = new AssetType<unknown>("font");
const kSerif = { id: "serif", kind: "font" };

function scene(
  id: string
): AssetReferenceData {
  return { id, kind: "scene" };
}

function createSlots(
  picked: AssetReferenceData | null = null
) {
  const dependencies = new DependencyIndex();
  dependencies.set("house", [scene("room")]);
  dependencies.set("room", [scene("level")]);
  dependencies.set("tree", [{ id: "map", kind: "voxelmap" }]);
  const records = new Map([["serif", { ...kSerif, path: "fonts/serif.ttf" }]]);
  const picks: AssetPickOptions[] = [];
  const opened: unknown[] = [];
  const session = {
    catalog: {
      dependencies,
      record: (id: string) => records.get(id)
    },
    pickAsset: (options: AssetPickOptions) => {
      picks.push(options);

      return Promise.resolve(picked);
    }
  } as unknown as Pick<EditorSession, "catalog" | "pickAsset">;
  const slots = new SessionAssetSlots({
    session,
    sceneId: "level",
    descriptors: [FONT_ASSET],
    open: (...asset) => opened.push(asset)
  });

  return { slots, picks, opened };
}

describe("SessionAssetSlots", () => {
  test("offers only the scenes that do not include the open scene", async() => {
    const { slots, picks } = createSlots(scene("tree"));

    assert.deepEqual(await slots.pickScene(), scene("tree"));

    const [{ kinds, accepts }] = picks;
    assert.deepEqual([...kinds].map(({ kind }) => kind), ["scene"]);
    assert.ok(accepts);
    assert.deepEqual(
      ["level", "house", "room", "tree", "empty"].filter((id) => accepts(scene(id))),
      ["tree", "empty"]
    );
  });

  test("picks an asset of the slot's kind, starting from the current one", async() => {
    const { slots, picks } = createSlots(kSerif);

    assert.deepEqual(await slots.pick(kFont, kSerif), kSerif);
    assert.deepEqual(picks, [{ kinds: [FONT_ASSET], title: "Pick a font", current: kSerif }]);
    await assert.rejects(slots.pick(new AssetType<unknown>("map"), null), /no "map" descriptor/);
  });

  test("names, opens and loads an asset of the catalog, by its id and kind", () => {
    const { slots, opened } = createSlots();

    assert.deepEqual([kSerif, scene("gone")].map((asset) => slots.name(asset)), ["serif", "Missing asset"]);
    assert.deepEqual(
      [
        new AssetReference("serif", kFont),
        new AssetReference("serif", new AssetType("texture")),
        new AssetReference("gone", kFont)
      ].map((reference) => slots.canLoad(reference)),
      [true, false, false]
    );

    slots.open?.(kSerif, "A");
    assert.deepEqual(opened, [["serif", "A"]]);
  });
});
