// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  VOXEL_LAYER_COMMAND_ACTIONS,
  VOXEL_TEMPLATE_COMMAND_ACTIONS
} from "../../../src/document/commands/index.ts";
import {
  deserializeVoxelWorld,
  serializeVoxelLayer,
  serializeVoxelTemplate,
  serializeVoxelWorld
} from "../../../src/document/serialization/index.ts";
import { VoxelWorld } from "../../../src/document/world/index.ts";
import { makeObject, recordCommands } from "../../helpers/fakes.ts";
import { flatPatch } from "../../helpers/voxelPatch.ts";
import { layerNames } from "../../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kNext = { x: 1, y: 0, z: 0 };
const kCases: [
  actions: string,
  act: (world: VoxelWorld) => unknown,
  check?: (remote: VoxelWorld) => void
][] = [
  ["added", (world) => world.addLayer("Deco", { visible: false, compositing: "replace" })],
  ["removed", (world) => world.removeLayer("Ground")],
  ["updated", (world) => world.updateLayer("Ground", { visible: false, anchor: true })],
  [
    "position-updated position-updated",
    (world) => {
      world.placeLayer("Ground", { x: 2, y: 0, z: 0 });
      world.translateLayer("Ground", { x: 3, y: 1, z: 0 });
    },
    (remote) => assert.deepEqual(remote.findLayer("Ground")?.position, { x: 5, y: 1, z: 0 })
  ],
  [
    "position-rebased",
    (world) => world.rebaseLayer("Ground", kNext),
    (remote) => assert.equal(remote.voxelAt(kNext)?.blockId, 2)
  ],
  [
    "layer-moved",
    (world) => world.moveLayerTo("Top", 2),
    (remote) => assert.deepEqual(layerNames(remote), ["Ground", "Bottom", "Top"])
  ],
  [
    "layer-transformed",
    (world) => world.transformLayer("Ground", { rotation: 1, flipY: true }),
    (remote) => assert.equal(remote.voxelAt(kOrigin)?.blockId, 2)
  ],
  [
    "cloned cloned",
    (world) => {
      world.cloneLayer("Ground");
      world.cloneLayer("Ground");
    },
    (remote) => assert.deepEqual(
      layerNames(remote),
      ["Top", "Ground (1)", "Ground (2)", "Ground", "Bottom"]
    )
  ],
  [
    "merged",
    (world) => world.mergeLayer("Ground", "Bottom"),
    (remote) => assert.equal(remote.voxelAt(kOrigin)?.blockId, 1)
  ],
  ["world-rechunked", (world) => world.rechunk(16)],
  [
    "voxels-patched",
    (world) => world.placeVoxel("Ground", { position: kNext, blockId: 3, rotation: 1, merge: true }),
    (remote) => assert.deepEqual(remote.voxelAt(kNext)?.partner, { blockId: 3, transform: 1 })
  ],
  [
    "voxels-patched voxels-patched",
    (world) => world.transaction(() => {
      world.placeVoxel("Ground", { position: { x: 0, y: 0, z: 1 }, blockId: 3 });
      world.transformLayer("Ground", { rotation: 2 });
      world.placeVoxel("Top", { position: { x: 0, y: 1, z: 0 }, blockId: 6 });
      world.removeVoxel("Ground", { position: { x: 0, y: 0, z: 1 } });
      world.patchVoxels("Ground", flatPatch([9, 0, 0, 4, 5]));
    }),
    (remote) => assert.equal(remote.voxelAt(kNext)?.blockId, 3)
  ],
  [
    "voxels-patched",
    (world) => world.templates.place("steps", {
      layerName: "Ground",
      position: { x: 5, y: 0, z: 5 },
      transform: { rotation: 3, flipY: true }
    })
  ],
  ["object-layer-added", (world) => world.objectLayers.add("Spawns")],
  ["object-layer-removed", (world) => world.objectLayers.remove("To")],
  ["object-layer-updated", (world) => world.objectLayers.update("From", { visible: false })],
  ["object-added", (world) => world.objectLayers.addObject("To", makeObject({ id: "obj3", x: 5 }))],
  ["object-removed", (world) => world.objectLayers.removeObject("From", "obj1")],
  [
    "object-updated",
    (world) => world.objectLayers.updateObject("From", "obj1", { x: 10, visible: false })
  ],
  [
    "object-reordered",
    (world) => world.objectLayers.reorderObject("From", "obj2", "obj1", "before"),
    (remote) => assert.equal(remote.objectLayers.get("From")?.objects[0].id, "obj2")
  ],
  [
    "object-moved",
    (world) => world.objectLayers.moveObject("From", "obj1", "To"),
    (remote) => assert.equal(remote.objectLayers.get("To")?.objects[0].id, "obj1")
  ],
  [
    "template-defined",
    (world) => world.templates.createFromLayer("Ground", { name: "Pair" }),
    (remote) => assert.equal(remote.templates.get("template_0")?.voxelCount, 2)
  ],
  [
    "template-defined",
    (world) => world.templates.transform("steps", { rotation: 1 }),
    (remote) => assert.deepEqual(remote.templates.get("steps")?.size, { x: 1, y: 1, z: 2 })
  ],
  [
    "template-updated",
    (world) => world.templates.update("steps", { name: "Stairs", properties: { tag: "x" } })
  ],
  ["template-removed", (world) => world.templates.remove("steps")]
];

function makePeers() {
  const local = new VoxelWorld(4);
  const remote = new VoxelWorld(4);
  local.addLayer("Bottom", { properties: { biome: "forest" } });
  local.addLayer("Ground", { properties: { seed: 7 } });
  local.addLayer("Top");
  local.placeVoxel("Bottom", { position: kOrigin, blockId: 9 });
  local.placeVoxelBulk("Ground", [
    { position: kOrigin, blockId: 1 },
    { position: kOrigin, blockId: 3, flipY: true, merge: true },
    { position: kNext, blockId: 2 }
  ]);
  local.objectLayers.add("From");
  local.objectLayers.add("To");
  local.objectLayers.addObject("From", makeObject({ id: "obj1" }));
  local.objectLayers.addObject("From", makeObject({ id: "obj2" }));
  local.templates.createFromLayer("Ground", { name: "Steps", id: "steps" });
  deserializeVoxelWorld(structuredClone(serializeVoxelWorld(local)), remote);

  return { local, remote, commands: recordCommands(local) };
}

function readState(
  world: VoxelWorld
): unknown {
  return {
    layers: world.layers().map(serializeVoxelLayer),
    objectLayers: world.objectLayers.toArray().map(({ id, ...rest }) => structuredClone(rest)),
    templates: world.templates.toArray().map((template) => serializeVoxelTemplate(template))
  };
}

describe("command round-trip", () => {
  for (const [actions, act, check] of kCases) {
    it(`replays ${actions}`, () => {
      const { local, remote, commands } = makePeers();
      const before = readState(remote);
      act(local);
      for (const command of commands) {
        remote.applyCommand(structuredClone(command));
      }
      assert.equal(commands.map(({ action }) => action).join(" "), actions);
      assert.notDeepEqual(readState(remote), before);
      assert.deepEqual(readState(remote), readState(local));
      check?.(remote);
    });
  }

  it("preserves sibling order when a saved map is loaded", () => {
    const { local } = makePeers();
    local.objectLayers.reorderObject("From", "obj2", "obj1", "before");

    const restored = new VoxelWorld(4);
    deserializeVoxelWorld(structuredClone(serializeVoxelWorld(local)), restored);

    assert.deepEqual(
      restored.objectLayers.get("From")?.objects.map((object) => object.id),
      ["obj2", "obj1"]
    );
  });

  it("covers every layer and template command action", () => {
    const covered = kCases.flatMap(([actions]) => actions.split(" "));
    assert.deepEqual(
      [...VOXEL_LAYER_COMMAND_ACTIONS, ...VOXEL_TEMPLATE_COMMAND_ACTIONS]
        .filter((action) => !covered.includes(action)),
      []
    );
  });
});
