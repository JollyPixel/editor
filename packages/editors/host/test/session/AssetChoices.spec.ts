// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AssetChoices,
  type AssetChoiceNode,
  type AssetChoicesOptions
} from "#src/session/picker/AssetChoices.ts";
import { FakeSessionCatalog } from "../helpers/session/catalog.ts";

// CONSTANTS
const kForest = {
  id: "forest",
  kind: "voxelmap"
};

type Outline = string | { [folder: string]: Outline[]; };

function outline(
  node: AssetChoiceNode
): Outline {
  return node.children === undefined ?
    node.label :
    { [node.label]: node.children.map(outline) };
}

function setup(
  options: Partial<AssetChoicesOptions> = {}
) {
  const catalog = new FakeSessionCatalog([
    "maps/forest.voxelmap",
    "maps/caves/deep.voxelmap",
    "map10.voxelmap",
    "map2.voxelmap",
    "blocks/stone.blockset"
  ].map((path) => {
    const [id, kind] = path.slice(path.lastIndexOf("/") + 1).split(".");

    return { id, kind, path };
  }));

  return {
    catalog,
    choices: new AssetChoices({
      catalog,
      kinds: [
        {
          kind: "voxelmap",
          label: "Voxel map",
          extension: ".voxelmap"
        }
      ],
      ...options
    })
  };
}

describe("AssetChoices", () => {
  test("lists only the requested kinds, folders first, and drops folders without one", () => {
    const { choices } = setup();

    assert.deepEqual(choices.nodes.map(outline), [
      { maps: [{ caves: ["deep"] }, "forest"] },
      "map2",
      "map10"
    ]);
    assert.deepEqual(choices.expanded, ["folder:maps/", "folder:maps/caves/"]);
  });

  test("leaves out the assets it is told not to accept", () => {
    const { choices } = setup({
      accepts: ({ id }) => id !== "forest" && id !== "map2"
    });

    assert.deepEqual(choices.nodes.map(outline), [{ maps: [{ caves: ["deep"] }] }, "map10"]);
  });

  test("preselects a current asset still in the catalog, and chooses only an asset row", () => {
    const { choices } = setup({ current: kForest });
    assert.deepEqual(choices.selected, ["asset:forest"]);
    assert.deepEqual(choices.chosen, kForest);

    choices.select(["folder:maps/"]);
    assert.deepEqual(choices.selected, ["folder:maps/"]);
    assert.equal(choices.chosen, null);

    const { choices: stale } = setup({
      current: {
        id: "gone",
        kind: "voxelmap"
      }
    });
    assert.deepEqual(stale.selected, []);
    assert.equal(stale.chosen, null);
  });

  test("follows catalog changes until disposed, and drops a removed selection", async() => {
    const { catalog, choices } = setup({ current: kForest });
    let changes = 0;
    choices.on("change", () => changes++);

    await catalog.remove("forest");
    assert.equal(choices.chosen, null);
    assert.deepEqual(choices.nodes.map(outline), [{ maps: [{ caves: ["deep"] }] }, "map2", "map10"]);

    choices.dispose();
    await catalog.remove("deep");
    assert.equal(changes, 1);
  });

  test("activating a folder toggles it and activating an asset chooses it", () => {
    const { choices } = setup();

    assert.equal(choices.activate("folder:maps/"), null);
    assert.deepEqual(choices.expanded, ["folder:maps/caves/"]);
    choices.activate("folder:maps/");
    assert.equal(choices.expanded.length, 2);

    assert.deepEqual(choices.activate("asset:forest"), kForest);
    assert.deepEqual(choices.chosen, kForest);
  });
});
