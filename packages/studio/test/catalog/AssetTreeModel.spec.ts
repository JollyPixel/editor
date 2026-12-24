// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetOccupancy } from "../../src/catalog/AssetOccupancy.ts";
import { AssetPath } from "../../src/catalog/AssetPath.ts";
import {
  AssetTreeModel,
  type AssetTreeNode,
  type AssetTreeOverlay
} from "../../src/catalog/AssetTreeModel.ts";
import {
  folderId,
  record
} from "../helpers/assets.ts";
import {
  COMPANION_EDGES,
  COMPANION_RECORDS,
  TREE_RECORDS,
  createCompanionModel,
  createDependencies,
  shape
} from "../helpers/assetTree.ts";

// CONSTANTS
const kModel = new AssetTreeModel(TREE_RECORDS);
const kNoOverlay: AssetTreeOverlay = {
  labels: new Map(),
  rows: new Map(),
  occupancy: AssetOccupancy.EMPTY
};

function badged(
  nodes: readonly AssetTreeNode[]
): string[] {
  return nodes.flatMap((node) => [
    ...(node.badges ?? []).map((badge) => `${node.label}: ${badge.title}`),
    ...badged(node.children ?? [])
  ]);
}

describe("AssetTreeModel.nodes", () => {
  test("groups records into path prefix folders, folders first, sorted", () => {
    assert.deepEqual(shape(kModel.nodes), [
      ["maps", ["cave.voxelmap.json", "overworld.voxelmap.json"]],
      ["textures", [["blocks", ["stone.pixelart"]], "A.pixelart", "b.pixelart"]],
      "README.bin"
    ]);
    assert.deepEqual(AssetTreeModel.EMPTY.nodes, []);
  });

  test("gives stable ids, renamable rows and data to folders and assets", () => {
    const maps = kModel.node("folder:maps");
    const cave = kModel.node("asset:map-2");

    assert.partialDeepStrictEqual(maps, {
      icon: "folder",
      renamable: true,
      data: {
        type: "folder",
        path: AssetPath.parse("maps")
      }
    });
    assert.partialDeepStrictEqual(cave, {
      renamable: true,
      data: {
        type: "asset",
        id: "map-2",
        kind: "voxelmap",
        path: AssetPath.parse("maps/cave.voxelmap.json")
      }
    });
    assert.equal(cave?.children, undefined);
  });

  test("resolves icons and details per kind", () => {
    const model = new AssetTreeModel(TREE_RECORDS, {
      kindRules: {
        kindIcon: (kind) => (kind === "voxelmap" ? "map" : undefined),
        kindDetail: (kind) => (kind === "binary" ? "no editor" : undefined),
        nameAsset: (_kind, path, name) => path.withName(name)
      }
    });

    assert.deepEqual(
      ["asset:map-1", "asset:readme"].map((id) => {
        const node = model.node(id);

        return [node?.icon, node?.detail];
      }),
      [["map", undefined], [undefined, "no editor"]]
    );
  });

  test("shows a given folder, whatever the kind filter", () => {
    const model = new AssetTreeModel(TREE_RECORDS, {
      kind: "binary",
      folders: [AssetPath.parse("maps/caves/deep")]
    });

    assert.deepEqual(shape(model.nodes), [
      ["maps", [["caves", [["deep", []]]]]],
      "README.bin"
    ]);
    assert.deepEqual(
      Array.from(model.folders(), String).sort(),
      ["maps", "maps/caves", "maps/caves/deep"]
    );
  });

  test("filters by kind, hiding the folders that hold only other kinds at any depth", () => {
    const records = [
      ...TREE_RECORDS,
      record("map-in-textures", "voxelmap", "textures/level.voxelmap.json"),
      record("map-deep", "voxelmap", "worlds/north/caves/deep.voxelmap.json"),
      record("tex-in-worlds", "pixelart", "worlds/south/sand.pixelart")
    ];
    const model = new AssetTreeModel(records, { kind: "voxelmap" });

    assert.deepEqual(shape(model.nodes), [
      ["maps", ["cave.voxelmap.json", "overworld.voxelmap.json"]],
      ["textures", ["level.voxelmap.json"]],
      ["worlds", [["north", [["caves", ["deep.voxelmap.json"]]]]]]
    ]);
    assert.equal(model.has(folderId("textures/blocks")), false);
    assert.equal(model.has("asset:readme"), false);
    assert.deepEqual(
      new AssetTreeModel(TREE_RECORDS, { kind: null }).nodes,
      kModel.nodes
    );
  });
});

describe("AssetTreeModel companions", () => {
  test("nests an asset under the same-named asset that references it, with no toggle", () => {
    const model = createCompanionModel();

    assert.deepEqual(shape(model.nodes), [
      ["maps", [
        "cave.voxelmap.json",
        ["overworld.voxelmap.json", ["overworld.blockset.json"]]
      ]],
      ["models", [
        "hero.bin",
        ["hero.voxelmodel.json", ["hero.pixelart"]]
      ]]
    ]);
    assert.equal(model.node("asset:map-overworld")?.collapsible, false);
    assert.equal(model.node("asset:map-cave")?.collapsible, undefined);
  });

  test("nests nothing without a single same-named owner in the same folder", () => {
    const rival = record("rival", "voxelmodel", "maps/overworld.voxelmodel.json");
    const models: Array<[string, AssetTreeModel]> = [
      ["no dependencies", new AssetTreeModel(COMPANION_RECORDS)],
      ["another folder", createCompanionModel([
        COMPANION_RECORDS[0],
        record("blockset-overworld", "blockset", "blocksets/overworld.blockset.json")
      ])],
      ["two owners", createCompanionModel([...COMPANION_RECORDS, rival], {
        ...COMPANION_EDGES,
        rival: ["blockset-overworld"]
      })],
      ["a cycle", createCompanionModel(COMPANION_RECORDS, {
        "map-overworld": ["blockset-overworld"],
        "blockset-overworld": ["map-overworld"]
      })]
    ];

    for (const [reason, model] of models) {
      for (const id of ["map-overworld", "blockset-overworld", "rival"]) {
        assert.equal(model.node(`asset:${id}`)?.children, undefined, `${id}, ${reason}`);
      }
    }
  });

  test("keeps a companion under its shown owner, or in its folder when the filter hides it", () => {
    for (const [kind, expected] of [
      ["blockset", [["maps", ["overworld.blockset.json"]]]],
      ["voxelmodel", [["models", [["hero.voxelmodel.json", ["hero.pixelart"]]]]]]
    ] as const) {
      const model = new AssetTreeModel(COMPANION_RECORDS, {
        kind,
        dependencies: createDependencies(COMPANION_EDGES)
      });

      assert.deepEqual(shape(model.nodes), expected);
    }
  });
});

describe("AssetTreeModel.present", () => {
  test("replaces labels and sorts extra rows into their folder, without touching the model", () => {
    const presented = kModel.present({
      ...kNoOverlay,
      labels: new Map([["asset:map-2", "tunnel.voxelmap.json"]]),
      rows: new Map([
        [folderId("textures/blocks"), [{ id: "pending:1", label: "dirt.pixelart" }]],
        [folderId(""), [{ id: "pending:2", label: "A.bin" }]]
      ])
    });

    assert.deepEqual(shape(presented), [
      ["maps", ["tunnel.voxelmap.json", "overworld.voxelmap.json"]],
      ["textures", [
        ["blocks", ["dirt.pixelart", "stone.pixelart"]],
        "A.pixelart",
        "b.pixelart"
      ]],
      "A.bin",
      "README.bin"
    ]);
    assert.equal(kModel.node("asset:map-2")?.label, "cave.voxelmap.json");
    assert.equal(kModel.present(kNoOverlay), kModel.nodes);
  });

  test("badges the open assets, an owner of companions included, never a folder", () => {
    const alice = {
      clientId: "alice",
      displayName: "Alice",
      color: "red"
    };
    const occupancy = new AssetOccupancy([
      [alice, { open: ["model-hero", "texture-hero"], focused: "model-hero" }]
    ]);

    assert.deepEqual(badged(createCompanionModel().present({ ...kNoOverlay, occupancy })), [
      "hero.voxelmodel.json: Alice · Editing",
      "hero.pixelart: Alice · Open"
    ]);
  });
});
