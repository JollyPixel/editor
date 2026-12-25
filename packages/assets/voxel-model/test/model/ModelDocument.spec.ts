// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  modelChangeLabel,
  removedModelNodes
} from "#src/model/command/modelCommands.ts";
import { MaterialSurface } from "#src/model/materials/MaterialSurface.ts";
import {
  ModelDocument,
  type ModelChange
} from "#src/model/ModelDocument.ts";
import type { VoxelModelCommand } from "#src/model/types.ts";
import { BlockNet } from "#src/model/uv/BlockNet.ts";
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
  UV,
  WALK
} from "../helpers/commands.ts";

function openModel(
  ...commands: VoxelModelCommand[]
) {
  const document = new ModelDocument();
  document.load(createTree(...commands).toJSON());
  const changes: ModelChange[] = [];
  document.on("change", (change) => changes.push(change));

  return { document, changes };
}

describe("ModelDocument", () => {
  test("each edit commits its command, labelled after what it touched", () => {
    const { document, changes } = openModel(
      blockAdded("Arm"),
      folderAdded("Limbs"),
      materialAdded("Iron"),
      materialFolderAdded("Metals")
    );
    const arm = { id: "Arm" };
    const props = { id: "Props" };
    const iron = { id: "Iron" };
    const walk = { id: "walk", path: "Tail" };
    const flipAxes = { x: true, y: false, z: false };
    const transforms = [{ ...arm, transform: TRANSFORM }];
    const plane = { type: "plane" } as const;
    const { bindings: _bindings, ...reference } = WALK;
    const cases: [edit: () => unknown, command: VoxelModelCommand, label: string][] = [
      [
        () => document.addBlock({ id: "Leg", name: "Leg", parentId: "Limbs", uv: UV, materialId: "Iron" }),
        blockAdded("Leg", "Limbs", { materialId: "Iron" }),
        "Add Leg"
      ],
      [
        () => document.addFolder({ id: "Props", name: "Props", beforeId: "Arm" }),
        { ...folderAdded("Props"), beforeId: "Arm" },
        "Add Props"
      ],
      [
        () => document.rename("Props", "Bits"),
        { action: "node-renamed", ...props, name: "Bits" },
        "Rename Props"
      ],
      [
        () => document.lock("Props", true),
        { action: "node-lock-changed", ...props, locked: true },
        "Lock Bits"
      ],
      [
        () => document.lock("Props", false),
        { action: "node-lock-changed", ...props, locked: false },
        "Unlock Bits"
      ],
      [
        () => document.move("Arm", "Limbs", { transforms, beforeId: "Leg" }),
        { action: "node-moved", ...arm, parentId: "Limbs", transforms, beforeId: "Leg" },
        "Move Arm"
      ],
      [
        () => document.move("Arm", null),
        { action: "node-moved", ...arm, parentId: null, transforms: [] },
        "Move Arm"
      ],
      [
        () => document.transform("Arm", TRANSFORM, { flipAxes, uv: UV }),
        { action: "node-transformed", ...arm, transform: TRANSFORM, flipAxes, uv: UV },
        "Transform Arm"
      ],
      [
        () => document.transform("Arm", TRANSFORM),
        { action: "node-transformed", ...arm, transform: TRANSFORM },
        "Transform Arm"
      ],
      [() => document.updateUv("Arm", UV), { action: "node-uv-changed", ...arm, uv: UV }, "Edit UVs of Arm"],
      [
        () => document.updateShape("Arm", plane, UV),
        { action: "node-shape-changed", ...arm, shape: plane, uv: UV },
        "Set shape of Arm"
      ],
      [
        () => document.assignMaterial("Arm", "Iron"),
        { action: "node-material-changed", ...arm, materialId: "Iron" },
        "Set material of Arm"
      ],
      [() => document.remove("Arm"), { action: "node-removed", ...arm }, "Delete Arm"],
      [
        () => document.addMaterial({ id: "Gold", name: "Gold", parentId: "Metals" }),
        materialAdded("Gold", "Metals"),
        "Add material Gold"
      ],
      [
        () => document.addMaterialFolder({ id: "Woods", name: "Woods", beforeId: "Iron" }),
        { ...materialFolderAdded("Woods"), beforeId: "Iron" },
        "Add folder Woods"
      ],
      [
        () => document.moveMaterial("Iron", "Metals", "Gold"),
        { action: "material-moved", ...iron, parentId: "Metals", beforeId: "Gold" },
        "Move Iron"
      ],
      [
        () => document.changeMaterial("Iron", { opacity: 0.5 }),
        { action: "material-changed", ...iron, surface: { opacity: 0.5 } },
        "Edit Iron"
      ],
      [
        () => document.renameMaterial("Iron", "Steel"),
        { action: "material-renamed", ...iron, name: "Steel" },
        "Rename Iron"
      ],
      [() => document.removeMaterial("Iron"), { action: "material-removed", ...iron }, "Delete Steel"],
      [
        () => document.removeMaterial("Metals", { keepContents: true }),
        { action: "material-removed", id: "Metals", keepContents: true },
        "Delete Metals"
      ],
      [
        () => document.linkAnimationSet(reference, { own: true }),
        { action: "animation-set-linked", link: { ...WALK, own: true } },
        "Link animation set"
      ],
      [
        () => document.shareAnimationSet("walk"),
        { action: "animation-set-owned", id: "walk", own: false },
        "Share animations as a set"
      ],
      [
        () => document.remapAnimationTrack("walk", "Tail", null),
        { action: "animation-binding-changed", ...walk, target: null },
        "Ignore Tail"
      ],
      [
        () => document.remapAnimationTrack("walk", "Tail", "Leg"),
        { action: "animation-binding-changed", ...walk, target: "Leg" },
        "Rebind Tail"
      ],
      [
        () => document.clearAnimationTrackRemap("walk", "Tail"),
        { action: "animation-binding-cleared", ...walk },
        "Reset Tail"
      ],
      [
        () => document.unlinkAnimationSet("walk"),
        { action: "animation-set-unlinked", id: "walk" },
        "Unlink animation set"
      ],
      [
        () => document.changeReferenceImage(REFERENCE_IMAGE),
        { action: "reference-image-changed", image: REFERENCE_IMAGE },
        "Change reference image"
      ],
      [
        () => document.changeReferenceImage(null),
        { action: "reference-image-changed", image: null },
        "Remove reference image"
      ]
    ];

    for (const [edit, command, label] of cases) {
      assert.ok(edit(), label);
      const [change, ...others] = changes.splice(0);
      assert.deepEqual(change.command, command);
      assert.equal(modelChangeLabel(change), label);
      assert.equal(change.origin, "local");
      assert.deepEqual(others, []);
    }
  });

  test("gives new entries their own id and default content", () => {
    const { document } = openModel();
    const [first, second] = [0, 1].map(() => document.addMaterial({ name: "Glow" }));
    const box = document.addBlock({ name: "Box" });
    const floor = document.addBlock({ name: "Floor", shape: { type: "plane" } });
    assert.ok(first && second && box && floor);

    assert.notEqual(first, second);
    assert.deepEqual(document.tree.toJSON(), {
      ...EMPTY_MODEL,
      nodes: [
        blockNode(box, null, { name: "Box", uv: BlockNet.create() }),
        blockNode(floor, null, {
          name: "Floor",
          shape: { type: "plane" },
          uv: BlockNet.create(undefined, { type: "plane" })
        })
      ],
      materials: [first, second].map((id) => {
        return { ...material(id), name: "Glow", surface: MaterialSurface.create() };
      })
    });
  });

  test("refuses a local or remote edit its tree rejects, without a change", () => {
    const { document, changes } = openModel(folderAdded("a"), folderAdded("b", "a"));
    const before = document.tree.toJSON();

    assert.equal(document.addBlock({ name: "Arm", parentId: "missing" }), null);
    assert.equal(document.addMaterial({ name: "Lost", parentId: "a" }), null);
    assert.equal(document.rename("missing", "x"), false);
    assert.equal(
      document.applyRemote({ action: "node-moved", id: "a", parentId: "b", transforms: [] }),
      false
    );

    assert.deepEqual(changes, []);
    assert.deepEqual(document.tree.toJSON(), before);
  });

  test("reports every node a removal takes with it, and none for other changes", () => {
    const { document, changes } = openModel(folderAdded("limbs"), blockAdded("arm", "limbs"));

    document.rename("arm", "Leg");
    document.applyRemote({ action: "node-removed", id: "limbs" });

    assert.deepEqual(changes.map(({ origin }) => origin), ["local", "remote"]);
    assert.deepEqual(
      changes.map(removedModelNodes),
      [[], [folderNode("limbs"), blockNode("arm", "limbs", { name: "Leg" })]]
    );
  });

  test("loads a snapshot as one reset, with no change events", () => {
    const { document, changes } = openModel(blockAdded("stale"));
    let resets = 0;
    document.on("reset", () => resets++);

    document.load({ ...EMPTY_MODEL, nodes: [folderNode("f")] });

    assert.equal(resets, 1);
    assert.deepEqual(changes, []);
    assert.deepEqual(document.tree.toJSON().nodes, [folderNode("f")]);
  });

  test("labels a peer keeping an animation set on the model", () => {
    const { document, changes } = openModel({ action: "animation-set-linked", link: WALK });

    document.applyRemote({ action: "animation-set-owned", id: "walk", own: true });

    assert.deepEqual(changes.map(modelChangeLabel), ["Keep animations on this model"]);
  });
});
