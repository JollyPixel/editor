// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import {
  VoxelDocument,
  type BlockRedefinition,
  type VoxelCommand,
  type VoxelWorldJSON
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  EditorMap,
  type BlockRegistryChange,
  type EditorMapEvents,
  type SyncedMap
} from "../../src/map/EditorMap.ts";
import {
  atlasTile,
  createBlock
} from "../helpers/blockSources.ts";
import { mapAccess } from "../helpers/mapAccess.ts";
import {
  granted,
  layerNames
} from "../helpers/mapLayers.ts";

// CONSTANTS
const kEvents: Array<keyof EditorMapEvents> = [
  "layerUpdated",
  "blockRegistryChanged",
  "materialGroupsChanged",
  "templatesChanged",
  "reset"
];

class FakeMap implements SyncedMap {
  readonly voxels = new VoxelDocument();
  loaded = false;
  replaced: VoxelWorldJSON[] = [];

  replaceWorld(
    data: VoxelWorldJSON
  ): void {
    this.replaced.push(data);
  }
}

function setup(
  map = new FakeMap(),
  access = mapAccess()
) {
  const editorMap = new EditorMap({
    map,
    defaultLayerName: "Ground",
    access
  });
  const seen: string[] = [];
  for (const event of kEvents) {
    editorMap.on(event, () => seen.push(event));
  }
  const changes: BlockRegistryChange[] = [];
  editorMap.on("blockRegistryChanged", (change) => changes.push(change));

  return {
    map,
    voxels: map.voxels,
    editorMap,
    seen,
    changes
  };
}

function command(
  action: string
): VoxelCommand {
  return { action } as VoxelCommand;
}

describe("EditorMap", () => {
  it("routes each document command family to its own signal, until disposed", () => {
    const { voxels, editorMap, seen } = setup();
    const actions = [
      "added",
      "block-defined",
      "blockset-added",
      "material-group-removed",
      "template-defined",
      "blend-group-defined"
    ];

    for (const [index, action] of actions.entries()) {
      voxels.emit("command", command(action), {
        origin: index % 2 === 0 ? "local" : "remote"
      });
    }
    assert.deepEqual(seen.splice(0), kEvents.slice(0, 4));

    editorMap.dispose();
    voxels.emit("command", command("added"), { origin: "local" });
    voxels.emit("loaded");
    assert.deepEqual(seen, []);
    assert.deepEqual(layerNames(voxels.world), []);
  });

  it("announces the default layer and every registry before the reset of a loaded map", () => {
    const { voxels, editorMap, seen } = setup();
    let namesOnReset: string[] = [];
    editorMap.on("reset", () => {
      namesOnReset = layerNames(voxels.world);
    });

    voxels.emit("loaded");

    assert.deepEqual(seen, kEvents);
    assert.deepEqual(namesOnReset, ["Ground"]);
  });

  it("tells a block that only moved its tiles from other block changes", () => {
    const { voxels, changes } = setup();
    const cases: [string, BlockRedefinition | undefined, BlockRegistryChange][] = [
      ["block-defined", "added", "added"],
      ["block-defined", "tiles", "retiled"],
      ["block-defined", "metadata", "redefined"],
      ["block-defined", "mesh", "redefined"],
      ["block-defined", "occlusion", "redefined"],
      ["block-moved", undefined, "moved"],
      ["block-removed", undefined, "removed"]
    ];

    for (const [action, redefinition] of cases) {
      voxels.emit("command", command(action), {
        origin: "local",
        redefinition
      });
    }
    assert.deepEqual(changes.splice(0), cases.map(([, , change]) => change));

    voxels.defineBlock(createBlock({ defaultTexture: atlasTile(0) }));
    voxels.defineBlock(createBlock({ defaultTexture: atlasTile(3, 1) }));
    assert.deepEqual(changes, ["added", "retiled"]);
  });

  it("reads its document, mirrors whether the map has loaded, and replaces its world", () => {
    const { map, voxels, editorMap } = setup();
    const data = { layers: [] } as unknown as VoxelWorldJSON;

    assert.equal(editorMap.world, voxels.world);
    assert.equal(editorMap.blocks, voxels.blocks);
    assert.equal(editorMap.materialGroups, voxels.materialGroups);
    assert.equal(editorMap.ready, false);
    map.loaded = true;
    assert.equal(editorMap.ready, true);

    editorMap.load(data);
    assert.deepEqual(map.replaced, [data]);
  });

  it("adds the default layer only to an empty map, for a role that can add one", () => {
    const loaded = new FakeMap();
    loaded.loaded = true;
    assert.deepEqual(layerNames(setup(loaded).voxels.world), ["Ground"]);

    const filled = setup().voxels;
    filled.world.addLayer("Sky");
    filled.emit("loaded");
    assert.deepEqual(layerNames(filled.world), ["Sky"]);

    const readOnly = setup(new FakeMap(), granted()).voxels;
    readOnly.emit("loaded");
    assert.deepEqual(layerNames(readOnly.world), []);
  });
});
