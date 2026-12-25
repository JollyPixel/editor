// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { InvalidEntryError } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import { captureModelImage } from "#src/model/command/modelCommands.ts";
import { restoreModelImages } from "#src/model/command/modelImages.ts";
import type {
  VoxelModelCommand,
  VoxelModelSnapshot
} from "#src/model/types.ts";
import {
  blockAdded,
  blockNode,
  createTree,
  EMPTY_MODEL,
  folderAdded,
  folderNode,
  material,
  materialAdded,
  materialFolderAdded,
  REFERENCE_IMAGE,
  TRANSFORM,
  WALK
} from "../helpers/commands.ts";

describe("ModelTree.load", () => {
  test("loads copies of a whole snapshot, a child listed before its parent included", () => {
    const node = blockNode("arm", "body", { materialId: "glass" });
    const referenceImage = { ...REFERENCE_IMAGE };
    const snapshot: VoxelModelSnapshot = {
      nodes: [node, blockNode("body")],
      materials: [material("glass")],
      animationSets: [WALK],
      referenceImage
    };
    const tree = createTree(blockAdded("stale"));

    tree.load(snapshot);
    Object.assign(node, { name: "Changed" });
    referenceImage.height = 1;

    assert.deepEqual(tree.toJSON(), {
      ...snapshot,
      nodes: [blockNode("body"), blockNode("arm", "body", { materialId: "glass" })],
      referenceImage: REFERENCE_IMAGE
    });
  });

  test("rejects a broken snapshot and keeps what it held", () => {
    const own = { ...WALK, own: true };
    const cases: Partial<VoxelModelSnapshot>[] = [
      { nodes: [blockNode("a"), folderNode("a")] },
      { nodes: [blockNode("a", "ghost")] },
      { nodes: [folderNode("a", "b"), folderNode("b", "a")] },
      { nodes: [folderNode("a", "a")] },
      { nodes: [blockNode("a", null, { materialId: "ghost" })], materials: [material("glass")] },
      { nodes: [blockNode("a", null, { materialId: "metals" })], materials: [folderNode("metals")] },
      { materials: [material("glass"), material("glass")] },
      { materials: [material("glass"), material("steel", "glass")] },
      { materials: [material("steel", "ghost")] },
      { materials: [folderNode("a", "b"), folderNode("b", "a")] },
      { animationSets: [WALK, WALK] },
      { animationSets: [own, { ...own, id: "run" }] },
      {
        animationSets: [
          { ...WALK, bindings: [{ path: "arm", target: null }, { path: "ARM", target: "Hand" }] }
        ]
      }
    ];
    const tree = createTree(materialAdded("glass"), blockAdded("body"));
    const before = tree.toJSON();

    for (const fields of cases) {
      assert.throws(
        () => tree.load({ ...EMPTY_MODEL, ...fields }),
        InvalidEntryError,
        JSON.stringify(fields)
      );
      assert.deepEqual(tree.toJSON(), before);
    }
  });
});

test("captureModelImage holds the entries a command changes, as they are before it", () => {
  const tree = createTree(
    materialFolderAdded("metals"),
    materialAdded("iron", "metals"),
    materialAdded("glass"),
    folderAdded("f"),
    blockAdded("a", "f", { materialId: "iron" }),
    blockAdded("b", null, { materialId: "glass" }),
    { action: "animation-set-linked", link: WALK }
  );
  const transforms = ["a", "b"].map((id) => {
    return { id, transform: TRANSFORM };
  });
  const cases: [command: VoxelModelCommand, nodes: string[], materials: string[], sets: string[]][] = [
    [blockAdded("c"), [], [], []],
    [{ action: "node-removed", id: "f" }, ["f", "a"], [], []],
    [{ action: "node-moved", id: "a", parentId: null, transforms }, ["a", "b"], [], []],
    [{ action: "node-renamed", id: "b", name: "B" }, ["b"], [], []],
    [{ action: "node-renamed", id: "missing", name: "B" }, [], [], []],
    [materialAdded("gold"), [], [], []],
    [{ action: "material-removed", id: "metals" }, ["a"], ["metals", "iron"], []],
    [{ action: "material-removed", id: "metals", keepContents: true }, [], ["metals", "iron"], []],
    [{ action: "material-removed", id: "missing", keepContents: true }, [], [], []],
    [{ action: "material-changed", id: "glass", surface: { opacity: 0.5 } }, [], ["glass"], []],
    [{ action: "material-moved", id: "missing", parentId: null }, [], [], []],
    [{ action: "animation-set-unlinked", id: "walk" }, [], [], ["walk"]],
    [{ action: "animation-set-linked", link: { ...WALK, id: "run" } }, [], [], []]
  ];

  for (const [command, nodes, materials, sets] of cases) {
    assert.deepEqual(captureModelImage(tree, command).before, {
      nodes: nodes.map((id) => tree.nodes.get(id)),
      materials: materials.map((id) => tree.materials.get(id)),
      animationSets: sets.map((id) => tree.animationSets.get(id))
    }, JSON.stringify(command));
  }
});

test("restoreModelImages takes a tree back to before the first of several commands", () => {
  const tree = createTree(blockAdded("arm"), { action: "reference-image-changed", image: REFERENCE_IMAGE });
  const before = tree.toJSON();
  const images = ([
    { action: "node-renamed", id: "arm", name: "Left" },
    { action: "reference-image-changed", image: null },
    { action: "node-renamed", id: "arm", name: "Right" }
  ] as const).map((command) => {
    const image = captureModelImage(tree, command);
    tree.apply(command);

    return image;
  });

  assert.deepEqual(restoreModelImages(tree, images), before);
  assert.deepEqual(restoreModelImages(tree, []), tree.toJSON());
});

test("ModelTree.placeable keeps a beforeId the tree would accept and drops one it would refuse", () => {
  const tree = createTree(
    folderAdded("limbs"),
    blockAdded("arm", "limbs"),
    blockAdded("body"),
    materialAdded("iron")
  );
  const leg = blockAdded("leg", "limbs");
  const move = { action: "node-moved", id: "body", parentId: "limbs", transforms: [] } as const;
  const sort = { action: "material-moved", id: "iron", parentId: null } as const;

  assert.deepEqual(tree.placeable({ ...leg, beforeId: "arm" }), { ...leg, beforeId: "arm" });
  assert.deepEqual(tree.placeable({ ...leg, beforeId: "body" }), leg);
  assert.deepEqual(tree.placeable({ ...move, transforms: [], beforeId: "gone" }), move);
  assert.deepEqual(tree.placeable({ ...sort, beforeId: "iron" }), sort);
});

describe("ModelTree block names", () => {
  test("compares names among blocks sharing a block parent, through folders", () => {
    const { nodes } = createTree(
      blockAdded("body"),
      blockAdded("arm", "body"),
      folderAdded("limbs", "body"),
      blockAdded("leg", "limbs")
    );
    const cases: [parentId: string | null, name: string, taken: boolean][] = [
      ["body", " ARM ", true],
      ["limbs", "arm", true],
      ["body", "leg", true],
      ["body", "limbs", false],
      ["arm", "arm", false],
      [null, "arm", false]
    ];
    for (const [parentId, name, taken] of cases) {
      assert.equal(nodes.blockNamesUnder(parentId).has(name), taken, `${name} under ${parentId}`);
    }
    assert.equal(nodes.blockNamesUnder("body", "arm").has("arm"), false);
  });

  test("reports every block whose name clashes with a sibling's", () => {
    const { nodes } = createTree(
      blockAdded("body"),
      blockAdded("a", "body", { name: "arm" }),
      folderAdded("limbs", "body"),
      blockAdded("b", "limbs", { name: "Arm" }),
      blockAdded("c", "body"),
      blockAdded("d", null, { name: "arm" })
    );

    assert.deepEqual(nodes.blockNameClashes(), new Set(["a", "b"]));
  });
});
