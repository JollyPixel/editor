// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { MaterialSurface } from "#src/model/materials/MaterialSurface.ts";
import { BlockTransform } from "#src/model/nodes/BlockTransform.ts";
import type { VoxelModelCommand } from "#src/model/types.ts";
import {
  assertVerdicts,
  blockAdded,
  blockNode,
  createTree,
  folderAdded,
  folderNode,
  ids,
  material,
  materialAdded,
  materialFolderAdded,
  TRANSFORM,
  UV
} from "../helpers/commands.ts";

// CONSTANTS
const kNodes = [
  blockAdded("body"),
  folderAdded("limbs", "body"),
  folderAdded("left", "limbs"),
  blockAdded("arm", "left"),
  folderAdded("loose"),
  blockAdded("prop", "loose")
];
const kMaterials = [
  materialFolderAdded("metals"),
  materialFolderAdded("alloys", "metals"),
  materialAdded("bronze", "alloys"),
  materialAdded("steel", "metals"),
  materialAdded("glass")
];
const kMirroredX = { x: true, y: false, z: false };

function moved(
  id: string,
  parentId: string | null,
  options: { beforeId?: string; transforms?: { id: string; transform: typeof TRANSFORM; }[]; } = {}
): VoxelModelCommand {
  return {
    action: "node-moved",
    id,
    parentId,
    transforms: [],
    ...options
  };
}

describe("ModelTree nodes", () => {
  test("accepts only the edits its nodes allow", () => {
    const missing = { id: "missing" };
    assertVerdicts(createTree(...kNodes, ...kMaterials), [
      blockAdded("new", "arm"),
      { ...blockAdded("new"), beforeId: "loose" },
      moved("arm", null),
      moved("loose", null, { beforeId: "body" }),
      { action: "node-removed", id: "limbs" }
    ], [
      blockAdded("body"),
      blockAdded("new", "missing"),
      blockAdded("new", null, { materialId: "ghost" }),
      { ...blockAdded("new"), beforeId: "arm" },
      { ...blockAdded("new"), beforeId: "missing" },
      { action: "node-removed", ...missing },
      { action: "node-renamed", ...missing, name: "X" },
      { action: "node-lock-changed", ...missing, locked: true },
      { action: "node-transformed", id: "limbs", transform: TRANSFORM },
      { action: "node-uv-changed", id: "limbs", uv: UV },
      { action: "node-uv-changed", ...missing, uv: UV },
      { action: "node-shape-changed", id: "limbs", shape: { type: "plane" }, uv: UV },
      { action: "node-material-changed", id: "limbs", materialId: "glass" },
      { action: "node-material-changed", ...missing, materialId: null },
      { action: "node-material-changed", id: "arm", materialId: "ghost" },
      { action: "node-material-changed", id: "arm", materialId: "metals" },
      moved("limbs", "limbs"),
      moved("limbs", "arm"),
      moved("limbs", "missing"),
      moved("loose", null, { beforeId: "loose" }),
      moved("loose", null, { beforeId: "arm" }),
      moved("arm", null, { transforms: [{ id: "limbs", transform: TRANSFORM }] })
    ]);
  });

  test("keeps blocks and folders in one tree, handing out copies", () => {
    const tree = createTree(...kNodes);

    assert.deepEqual(tree.toJSON().nodes, [
      blockNode("body"),
      folderNode("limbs", "body"),
      folderNode("left", "limbs"),
      blockNode("arm", "left"),
      folderNode("loose"),
      blockNode("prop", "loose")
    ]);
    assert.deepEqual(ids(tree.nodes.blocks()), ["body", "arm", "prop"]);
    assert.notEqual(tree.nodes.block("arm"), tree.nodes.block("arm"));
    assert.notEqual(tree.nodes.block("arm")?.uv, UV);

    const transform = structuredClone(TRANSFORM);
    tree.apply({ action: "node-transformed", id: "arm", transform });
    Object.assign(transform.position, { x: 9 });
    assert.deepEqual(tree.nodes.block("arm")?.transform, TRANSFORM);

    tree.apply({ action: "node-removed", id: "body" });
    assert.deepEqual(ids(tree.nodes.values()), ["loose", "prop"]);
  });

  test("derives the transform parent through folders", () => {
    const { nodes } = createTree(...kNodes);

    assert.deepEqual(
      ["arm", "prop", "body", "missing"].map((id) => nodes.findTransformParent(id)),
      ["body", null, null, null]
    );
    assert.deepEqual(
      ["left", "body", "loose", "missing", null].map((id) => nodes.findEnclosingBlock(id)),
      ["body", "body", null, null, null]
    );
  });

  test("places added and moved nodes before a sibling or last, with the transforms they carry", () => {
    const tree = createTree(...kNodes, { ...blockAdded("new"), beforeId: "loose" });
    const transform = BlockTransform.create({ position: { x: 1, y: 2, z: 3 } });
    assert.deepEqual(ids(tree.nodes.listChildren(null)), ["body", "new", "loose"]);

    tree.apply(moved("limbs", null, { beforeId: "body", transforms: [{ id: "arm", transform }] }));
    assert.deepEqual(ids(tree.nodes.listChildren(null)), ["limbs", "body", "new", "loose"]);
    assert.deepEqual(tree.nodes.block("arm"), blockNode("arm", "left", { transform }));

    tree.apply(moved("body", null));
    assert.deepEqual(ids(tree.nodes.listChildren(null)), ["limbs", "new", "loose", "body"]);
  });

  test("edits one block, a transform keeping the flip and UV layout it does not name", () => {
    const tree = createTree(blockAdded("a"), blockAdded("b"));
    const uv = { ...UV, rect: { x: 16, y: 0, width: 8, height: 8 } };
    const transform = BlockTransform.create({ size: { x: 2, y: 1, z: 1 } });

    tree.apply({ action: "node-renamed", id: "a", name: "Skull" });
    tree.apply({ action: "node-transformed", id: "a", transform: TRANSFORM, flipAxes: kMirroredX, uv });
    tree.apply({ action: "node-transformed", id: "a", transform });
    const edited = blockNode("a", null, { name: "Skull", transform, flipAxes: kMirroredX, uv });
    assert.deepEqual(tree.nodes.block("a"), edited);

    tree.apply({ action: "node-uv-changed", id: "a", uv: UV });
    assert.deepEqual(tree.nodes.block("a"), { ...edited, uv: UV });
    tree.apply({ action: "node-shape-changed", id: "a", shape: { type: "plane" }, uv });
    assert.deepEqual(tree.nodes.block("a"), { ...edited, shape: { type: "plane" } });
    assert.deepEqual(tree.nodes.block("b"), blockNode("b"));
  });

  test("locks everything under a locked node, and leaves no flag behind once unlocked", () => {
    const tree = createTree(
      ...kNodes,
      blockAdded("open", null, { locked: false }),
      { action: "node-lock-changed", id: "limbs", locked: true }
    );

    assert.deepEqual(
      ["body", "limbs", "arm", "prop", "open", "missing"].map((id) => tree.nodes.isLocked(id)),
      [false, true, true, false, false, false]
    );
    assert.deepEqual([...tree.nodes.lockedBlockIds()], ["arm"]);
    assert.deepEqual(tree.nodes.get("limbs"), { ...folderNode("limbs", "body"), locked: true });
    assert.deepEqual(tree.nodes.get("arm"), blockNode("arm", "left"));

    tree.apply({ action: "node-lock-changed", id: "limbs", locked: false });
    assert.deepEqual(tree.nodes.get("limbs"), folderNode("limbs", "body"));
  });
});

describe("ModelTree materials", () => {
  test("accepts only the edits its library allows", () => {
    assertVerdicts(createTree(...kMaterials), [
      { action: "material-moved", id: "alloys", parentId: null, beforeId: "glass" },
      { action: "material-removed", id: "metals", keepContents: true }
    ], [
      materialAdded("glass"),
      materialAdded("new", "glass"),
      materialFolderAdded("new", "ghost"),
      {
        action: "material-added",
        material: { ...material("new"), surface: MaterialSurface.create({ opacity: 1.5 }) }
      },
      { action: "material-moved", id: "metals", parentId: "alloys" },
      { action: "material-moved", id: "metals", parentId: "metals" },
      { action: "material-moved", id: "glass", parentId: "metals", beforeId: "glass" },
      { action: "material-moved", id: "glass", parentId: null, beforeId: "alloys" },
      { action: "material-removed", id: "ghost" },
      { action: "material-removed", id: "glass", keepContents: true },
      { action: "material-renamed", id: "ghost", name: "x" },
      { action: "material-changed", id: "metals", surface: MaterialSurface.create() },
      { action: "material-changed", id: "glass", surface: {} },
      { action: "material-changed", id: "glass", surface: { color: "red" } }
    ]);
  });

  test("renames, resurfaces and moves a material", () => {
    const tree = createTree(
      ...kMaterials,
      { action: "material-renamed", id: "glass", name: "Chrome" },
      { action: "material-changed", id: "glass", surface: { metalness: 1 } },
      { action: "material-changed", id: "glass", surface: { roughness: 0.2 } },
      { action: "material-moved", id: "glass", parentId: "metals", beforeId: "steel" }
    );

    assert.deepEqual(tree.materials.material("glass"), {
      ...material("glass", "metals"),
      name: "Chrome",
      surface: MaterialSurface.create({ metalness: 1, roughness: 0.2 })
    });
    assert.equal(tree.materials.material("metals"), undefined);
    assert.deepEqual(ids(tree.materials.listChildren("metals")), ["alloys", "glass", "steel"]);
    assert.deepEqual(ids(tree.materials.materials()), ["bronze", "glass", "steel"]);
  });

  test("points a block to a material and back to none", () => {
    const tree = createTree(...kMaterials, blockAdded("a", null, { materialId: "glass" }), folderAdded("f"));
    assert.deepEqual(
      ["a", "f", "missing"].map((id) => tree.nodes.blockMaterialId(id)),
      ["glass", undefined, undefined]
    );
    assert.deepEqual(["glass", "steel"].map((id) => tree.nodes.blocksUsing(id)), [["a"], []]);

    tree.apply({ action: "node-material-changed", id: "a", materialId: "steel" });
    assert.equal(tree.nodes.blockMaterialId("a"), "steel");
    tree.apply({ action: "node-material-changed", id: "a", materialId: null });
    assert.deepEqual(tree.nodes.block("a"), blockNode("a"));
  });

  test("removes a folder with its content, clearing its blocks, or lifts the content", () => {
    const blocks = ["bronze", "steel", "glass"]
      .map((materialId) => blockAdded(materialId, null, { materialId }));
    for (const [keepContents, materials, used] of [
      [false, [["glass", null]], [undefined, undefined, "glass"]],
      [
        true,
        [["alloys", null], ["bronze", "alloys"], ["steel", null], ["glass", null]],
        ["bronze", "steel", "glass"]
      ]
    ] as const) {
      const removal = { action: "material-removed", id: "metals", keepContents } as const;
      const tree = createTree(...kMaterials, ...blocks, removal);

      assert.deepEqual([...tree.materials.values()].map(({ id, parentId }) => [id, parentId]), materials);
      assert.deepEqual([...tree.nodes.blocks()].map(({ materialId }) => materialId), used);
    }
  });
});
