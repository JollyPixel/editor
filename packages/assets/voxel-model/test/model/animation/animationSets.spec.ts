// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  buildBlockPath,
  TrackBinding
} from "#src/model/animation/TrackBinding.ts";
import type {
  AnimationSetLinkJSON,
  VoxelModelCommand
} from "#src/model/types.ts";
import {
  assertVerdicts,
  blockAdded,
  createTree,
  folderAdded,
  ids,
  WALK
} from "../../helpers/commands.ts";

// CONSTANTS
const kTree = createTree(
  blockAdded("Body"),
  folderAdded("Limbs", "Body"),
  blockAdded("Arm.L", "Limbs"),
  blockAdded("Hand", "Arm.L"),
  blockAdded("first", "Body", { name: "Leg" }),
  blockAdded("second", "Limbs", { name: "Leg" })
);

function linked(
  fields: Partial<AnimationSetLinkJSON> = {}
): VoxelModelCommand {
  return {
    action: "animation-set-linked",
    link: { ...WALK, ...fields }
  };
}

test("ModelTree links animation sets once, owns one at most, and remaps any case of a track", () => {
  const remap = { action: "animation-binding-changed", id: "walk" } as const;
  const tree = createTree(
    linked({ own: true }),
    linked({ id: "run" }),
    { ...remap, path: "Arm", target: "Hand" },
    { ...remap, path: "Tail", target: null },
    { ...remap, path: "tail", target: "Wing" },
    { action: "animation-binding-cleared", id: "walk", path: "ARM" }
  );
  const bindings = [{ path: "tail", target: "Wing" }];
  assert.deepEqual(tree.animationSets.owned, { ...WALK, bindings, own: true });
  assertVerdicts(tree, [
    linked({ id: "jump" }),
    { action: "animation-set-owned", id: "walk", own: true },
    { action: "animation-set-owned", id: "run", own: false }
  ], [
    linked(),
    linked({ id: "jump", own: true }),
    linked({ id: "jump", bindings: [{ path: "arm", target: null }, { path: "ARM", target: "Hand" }] }),
    { action: "animation-set-owned", id: "run", own: true },
    { action: "animation-set-owned", id: "jump", own: false },
    { action: "animation-set-unlinked", id: "jump" },
    { ...remap, id: "jump", path: "A", target: null },
    { action: "animation-binding-cleared", id: "jump", path: "A" }
  ]);

  tree.apply({ action: "animation-set-owned", id: "walk", own: false });
  assert.deepEqual(tree.animationSets.get("walk"), { ...WALK, bindings });
  assertVerdicts(tree, [{ action: "animation-set-owned", id: "run", own: true }], []);
  tree.apply({ action: "animation-set-unlinked", id: "walk" });
  assert.deepEqual(ids(tree.animationSets.values()), ["run"]);
  assert.equal(tree.animationSets.size, 1);
});

describe("TrackBinding", () => {
  test("binds tracks by block path or remap, ignoring case and spaces, and reports the rest", () => {
    const bindings = [
      { path: "rig/leg", target: "Body/Arm.L/Hand" },
      { path: "Rig/Root", target: null },
      { path: "Rig/Tail", target: "Body/Wing" }
    ];
    const cases: [path: string, state: string, blockId: string | null, remap: object | null][] = [
      ["body/ARM.L/hand ", "bound", "Hand", null],
      ["Body", "bound", "Body", null],
      ["Body/Tail", "missing", null, null],
      ["Body/Leg", "ambiguous", null, null],
      ["Rig/Leg", "bound", "Hand", bindings[0]],
      ["Rig/root", "ignored", null, bindings[1]],
      ["Rig/Tail", "missing", null, bindings[2]]
    ];

    const binding = new TrackBinding(cases.map(([path]) => path), { ...WALK, bindings }, kTree);

    assert.deepEqual(
      [...binding].map(([path, { state, blockId, remap }]) => [path, state, blockId, remap]),
      cases
    );
    assert.equal(binding.get("Body")?.blockId, "Body");
    assert.deepEqual(
      binding.bound(),
      new Map([["body/ARM.L/hand ", "Hand"], ["Body", "Body"], ["Rig/Leg", "Hand"]])
    );
  });

  test("names a block by the track bound to it, then one remapped to its path, then its name path", () => {
    const bindings = [
      { path: "Rig/Root", target: null },
      { path: "Rig/Wrist", target: "body/arm.l/hand" }
    ];
    const cases: [tracks: string[], bindings: AnimationSetLinkJSON["bindings"], path: string][] = [
      [[], [], "Body/Arm.L/Hand"],
      [["Body", "body/arm.l/HAND"], bindings, "body/arm.l/HAND"],
      [[], bindings, "Rig/Wrist"]
    ];
    for (const [tracks, remaps, path] of cases) {
      assert.equal(new TrackBinding(tracks, { ...WALK, bindings: remaps }, kTree).trackPath("Hand"), path);
    }
    assert.equal(buildBlockPath(kTree, "Body"), "Body");
  });
});
