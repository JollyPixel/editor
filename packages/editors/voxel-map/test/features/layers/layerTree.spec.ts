// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  layerTreeNodes,
  withLayerBadges
} from "../../../src/features/layers/layerTree.ts";
import { MapObject } from "../../../src/features/layers/objects/MapObject.ts";
import { LayerVisibilityStore } from "../../../src/features/layers/LayerVisibilityStore.ts";
import {
  createLayeredWorld,
  DOOR,
  TRIGGERS,
  voxelRef
} from "../../helpers/mapLayers.ts";
import {
  cell,
  fillLayer
} from "../../helpers/voxels.ts";

function project(
  visibility = new LayerVisibilityStore(),
  editable = true
) {
  const world = createLayeredWorld();
  world.addLayer("House draft", { id: "template-draft:house" });
  fillLayer(world, "A", { "0,0,0": 1, "1,0,0": 1 });
  world.objectLayers.update("Triggers", { visible: false });
  DOOR.update(world, {
    locked: true,
    color: "#f4008d"
  });
  world.objectLayers.addObject("Spawns", {
    id: "spawn",
    name: "Spawn",
    visible: true,
    ...cell(0, 0, 0)
  });

  return layerTreeNodes(world, visibility, { canEdit: () => editable });
}

describe("layerTreeNodes", () => {
  test("projects voxel layers, object layers and their objects, but no template draft", () => {
    const nodes = project();

    assert.deepEqual(nodes.map((node) => node.label), ["C", "B", "A", "Triggers", "Spawns"]);
    assert.deepEqual(nodes[2], {
      id: "voxel:A",
      label: "A",
      icon: "voxel-layer",
      detail: "2 voxels",
      visible: true,
      data: voxelRef("A")
    });
    assert.deepEqual(nodes[3], {
      id: "object:Triggers",
      label: "Triggers",
      icon: "object-layer",
      visible: false,
      data: TRIGGERS,
      children: [
        {
          id: "obj:Triggers/door",
          label: "Door",
          icon: "object-area",
          iconColor: "#f4008d",
          visible: true,
          locked: true,
          renamable: true,
          data: DOOR
        }
      ]
    });
  });

  test("uses the derived color when an object has no assigned color", () => {
    const world = createLayeredWorld();
    const door = DOOR.objectIn(world);
    assert.ok(door);

    const nodes = layerTreeNodes(world, new LayerVisibilityStore(), {
      canEdit: () => true
    });

    assert.equal(nodes[3].children?.[0].iconColor, new MapObject(door).derivedColor);
  });

  test("shows local visibility overrides over the saved values", () => {
    const visibility = new LayerVisibilityStore();
    visibility.override("voxel:A", false);
    visibility.override(TRIGGERS.key, true);
    visibility.override(DOOR.key, false);

    const [, , layer, triggers] = project(visibility);

    assert.deepEqual(
      [layer.visible, triggers.visible, triggers.children?.[0].visible],
      [false, true, false]
    );
  });

  test("offers the lock toggle only on objects the user can change", () => {
    assert.equal(project()[4].children?.[0].locked, false);
    assert.equal(project(undefined, false)[3].children?.[0].locked, undefined);
  });
});

test("withLayerBadges marks the rows peers select, on copies of the nodes", () => {
  const nodes = project();
  const bob = {
    clientId: "bob",
    displayName: "bob",
    color: "#ff0000"
  };
  const badges = [{ color: "#ff0000", title: "bob" }];

  assert.deepEqual(withLayerBadges(nodes, new PeerMarks()), nodes);
  for (const [key, layerBadges, objectBadges] of [
    ["voxel:A", badges, undefined],
    [DOOR.key, undefined, badges]
  ] as const) {
    const [, , layer, triggers] = withLayerBadges(nodes, new PeerMarks([[bob, key]]));

    assert.deepEqual(layer.badges, layerBadges, key);
    assert.equal(triggers.badges, undefined, key);
    assert.deepEqual(triggers.children?.[0].badges, objectBadges, key);
  }
  assert.equal(nodes[2].badges, undefined);
});
