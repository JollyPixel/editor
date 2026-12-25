// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CommandHistory } from "@jolly-pixel/history";

// Import Internal Dependencies
import { modelChangeLabel } from "#src/model/command/modelCommands.ts";
import { ModelDocument } from "#src/model/ModelDocument.ts";
import { BlockTransform } from "#src/model/nodes/BlockTransform.ts";
import type { VoxelModelCommand } from "#src/model/types.ts";
import { BlockNet } from "#src/model/uv/BlockNet.ts";
import {
  blockAdded,
  createTree,
  folderAdded,
  ids,
  materialAdded,
  materialFolderAdded,
  REFERENCE_IMAGE,
  TRANSFORM,
  WALK
} from "../../helpers/commands.ts";

// CONSTANTS
const kScope = "model";
const kModel = createTree(
  materialFolderAdded("metal"),
  materialAdded("iron", "metal"),
  materialAdded("glass"),
  blockAdded("body", null, { materialId: "iron" }),
  folderAdded("limbs", "body"),
  blockAdded("arm", "limbs", { materialId: "iron" }),
  blockAdded("hand", "arm"),
  blockAdded("leg", "limbs"),
  blockAdded("head", "body"),
  { action: "animation-set-linked", link: { ...WALK, bindings: [{ path: "Body/Tail", target: null }] } }
).toJSON();
const kMoved = BlockTransform.create({ position: { x: 3, y: 0, z: 0 } });

type Edit = (document: ModelDocument) => unknown;

function openModel() {
  const document = new ModelDocument();
  document.load(kModel);
  const history = new CommandHistory<typeof kScope>();
  history.register({
    id: "model",
    document,
    keys: document.historyKeys,
    resolveScope: () => kScope,
    label: modelChangeLabel
  });

  return { document, history };
}

describe("model history round trips", () => {
  const kEdits: Record<string, Edit> = {
    "add a block": (document) => document.addBlock({ name: "Tail", parentId: "body", beforeId: "limbs" }),
    "remove a subtree": (document) => document.remove("limbs"),
    "rename a node": (document) => document.rename("arm", "Left Arm"),
    "lock a folder": (document) => document.lock("limbs", true),
    "move a node with transforms": (document) => document.move("arm", null, {
      transforms: [{ id: "arm", transform: kMoved }],
      beforeId: "body"
    }),
    "transform and flip a block": (document) => document.transform("hand", kMoved, {
      flipAxes: { x: true, y: false, z: false }
    }),
    "resize a block with its UV layout": (document) => document.transform(
      "leg",
      BlockTransform.create({ size: { x: 2, y: 1, z: 1 } }),
      { uv: BlockNet.create({ x: 48, y: 0 }) }
    ),
    "change a UV layout": (document) => document.updateUv("leg", BlockNet.create({ x: 32, y: 0 })),
    "reshape a block twice": (document) => {
      document.updateShape("leg", { type: "plane" }, BlockNet.create({ x: 48, y: 0 }, { type: "plane" }));
      document.updateShape("leg", { type: "box" }, BlockNet.create({ x: 64, y: 0 }));
    },
    "assign and clear a material": (document) => {
      document.assignMaterial("leg", "glass");
      document.assignMaterial("arm", null);
    },
    "add materials and folders": (document) => {
      document.addMaterial({ name: "Gold", parentId: "metal", beforeId: "iron" });
      document.addMaterialFolder({ name: "Woods" });
    },
    "remove a used material folder": (document) => document.removeMaterial("metal"),
    "remove a folder keeping its materials": (document) => document.removeMaterial("metal", {
      keepContents: true
    }),
    "move and rename a material": (document) => {
      document.moveMaterial("glass", "metal", "iron");
      document.renameMaterial("iron", "Steel");
    },
    "change a material surface": (document) => document.changeMaterial("iron", {
      opacity: 0.5,
      color: "#ff0000"
    }),
    "link an animation set": (document) => document.linkAnimationSet({ id: "run", kind: "voxelanimation" }),
    "unlink an animation set": (document) => document.unlinkAnimationSet("walk"),
    "link the model's own set and share it": (document) => {
      document.linkAnimationSet({ id: "own", kind: "voxelanimation" }, { own: true });
      document.shareAnimationSet("own");
    },
    "remap, change and drop track remaps": (document) => {
      document.remapAnimationTrack("walk", "Body/Arm", "Body/Leg");
      document.remapAnimationTrack("walk", "Body/Tail", "Body/Head");
      document.clearAnimationTrackRemap("walk", "Body/Tail");
    },
    "add and change the reference image": (document) => {
      document.changeReferenceImage(REFERENCE_IMAGE);
      document.changeReferenceImage({ ...REFERENCE_IMAGE, height: 9 });
    }
  };

  for (const [name, edit] of Object.entries(kEdits)) {
    test(`undoes and redoes: ${name}`, () => {
      const { document, history } = openModel();

      history.record(kScope, name, () => edit(document));
      const after = document.tree.toJSON();
      assert.notDeepEqual(after, kModel);

      for (let round = 0; round < 2; round++) {
        assert.ok(history.undo(kScope));
        assert.deepEqual(document.tree.toJSON(), kModel);
        assert.ok(history.redo(kScope));
        assert.deepEqual(document.tree.toJSON(), after);
      }
    });
  }
});

describe("modelHistoryKeys", () => {
  test("passes over a step a peer changed since, naming the peer, and leaves other peer edits alone", () => {
    const remap = { action: "animation-binding-changed", id: "walk" } as const;
    const cases: [title: string, edit: Edit, peer: VoxelModelCommand, undone: boolean][] = [
      [
        "the same name",
        (document) => document.rename("arm", "A"),
        { action: "node-renamed", id: "arm", name: "Peer" },
        false
      ],
      [
        "the name of a moved block",
        (document) => document.transform("arm", kMoved),
        { action: "node-renamed", id: "arm", name: "Peer" },
        true
      ],
      [
        "the name of another block",
        (document) => document.rename("arm", "A"),
        { action: "node-renamed", id: "leg", name: "Peer" },
        true
      ],
      [
        "a block moved with its folder",
        (document) => document.move("limbs", null, { transforms: [{ id: "arm", transform: kMoved }] }),
        { action: "node-transformed", id: "arm", transform: TRANSFORM },
        false
      ],
      [
        "a node inside the added folder",
        (document) => document.addFolder({ id: "props", name: "Props" }),
        folderAdded("box", "props"),
        false
      ],
      [
        "a node moved inside the added folder",
        (document) => document.addFolder({ id: "props", name: "Props" }),
        { action: "node-moved", id: "leg", parentId: "props", transforms: [] },
        false
      ],
      [
        "a material inside the added folder",
        (document) => document.addMaterialFolder({ id: "woods", name: "Woods" }),
        materialAdded("oak", "woods"),
        false
      ],
      [
        "the same surface field",
        (document) => document.changeMaterial("iron", { color: "#00ff00" }),
        { action: "material-changed", id: "iron", surface: { color: "#0000ff" } },
        false
      ],
      [
        "another surface field",
        (document) => document.changeMaterial("iron", { color: "#00ff00" }),
        { action: "material-changed", id: "iron", surface: { opacity: 0.9 } },
        true
      ],
      [
        "the same track in another case",
        (document) => document.remapAnimationTrack("walk", "Rig", "Body"),
        { ...remap, path: "RIG", target: "Head" },
        false
      ],
      [
        "another track",
        (document) => document.remapAnimationTrack("walk", "Rig", "Body"),
        { ...remap, path: "Foot", target: "Head" },
        true
      ],
      [
        "the reference image",
        (document) => document.changeReferenceImage(REFERENCE_IMAGE),
        { action: "reference-image-changed", image: { ...REFERENCE_IMAGE, opacity: 1 } },
        false
      ]
    ];

    for (const [title, edit, peer, undone] of cases) {
      const { document, history } = openModel();
      const { document: expected } = openModel();
      const skips: unknown[] = [];
      history.on("skipped", (_scope, { refused }) => skips.push(refused));
      if (!undone) {
        edit(expected);
      }
      expected.applyRemote(peer);

      edit(document);
      document.applyRemote(peer, "peer-1");

      assert.equal(history.undo(kScope), undone, title);
      assert.deepEqual(skips, undone ? [] : [{ reason: "peer", clientId: "peer-1" }], title);
      assert.deepEqual(document.tree.toJSON(), expected.tree.toJSON(), title);
    }
  });

  test("a peer change blocks undoing every added folder around it", () => {
    const { document, history } = openModel();
    const refusals: unknown[] = [];
    history.on("skipped", (_scope, { refused }) => refusals.push(refused));
    document.addFolder({ id: "outer", name: "Outer" });
    document.addFolder({ id: "inner", name: "Inner", parentId: "outer" });

    document.applyRemote(folderAdded("box", "inner"), "peer-1");

    const refused = { reason: "peer", clientId: "peer-1" };
    assert.equal(history.undo(kScope), false);
    assert.deepEqual(refusals, [refused, refused]);
  });

  test("re-adds a node last when its old next sibling is gone", () => {
    const { document, history } = openModel();

    document.remove("arm");
    document.applyRemote({ action: "node-removed", id: "leg" });

    assert.ok(history.undo(kScope));
    assert.deepEqual(ids(document.tree.nodes.subtreeFrom("limbs")), ["limbs", "arm", "hand"]);
  });

  test("keeps steps across a reload and passes over the ones it changed", () => {
    const { document, history } = openModel();
    document.rename("head", "Skull");
    document.rename("arm", "A");
    const { nodes, ...rest } = document.tree.toJSON();

    document.load({
      ...rest,
      nodes: nodes.map((node) => (node.id === "arm" ? { ...node, name: "Reloaded" } : node))
    });

    assert.ok(history.undo(kScope));
    assert.equal(document.tree.nodes.get("arm")?.name, "Reloaded");
    assert.equal(document.tree.nodes.get("head")?.name, "head");
  });
});
