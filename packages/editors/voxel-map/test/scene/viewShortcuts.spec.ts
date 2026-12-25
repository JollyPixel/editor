// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import type * as THREE from "three";

// Import Internal Dependencies
import { viewShortcuts } from "../../src/scene/viewShortcuts.ts";
import {
  ObjectLayerRef,
  ViewStore
} from "../../src/state/index.ts";
import { setupLayers } from "../helpers/mapLayers.ts";
import { ShortcutSession } from "../helpers/shortcuts.ts";
import { createWorld } from "../helpers/voxels.ts";

function setup() {
  const keyboard = new ShortcutSession();
  const world = createWorld({
    Ground: { "0,0,0": 1 },
    Tower: { "4,3,2": 1 },
    Hidden: { "40,0,0": 1 }
  });
  world.updateLayer("Hidden", { visible: false });
  world.objectLayers.add("Triggers");
  world.objectLayers.addObject("Triggers", {
    id: "obj_1",
    name: "Area",
    visible: true,
    x: 20,
    y: 0,
    z: 0
  });
  const { selection, layers } = setupLayers(world);
  const view = new ViewStore(new Preferences());
  const framed: Array<THREE.Box3 | null> = [];
  keyboard.settings.bind(keyboard, viewShortcuts({
    view,
    camera: {
      frame: (bounds) => framed.push(bounds)
    },
    world,
    layers,
    selection
  }));

  return {
    keyboard,
    selection,
    layers,
    view,
    framed
  };
}

describe("viewShortcuts", () => {
  test("F frames the selected layer, or every visible one without a selection", () => {
    const { keyboard, selection, layers, framed } = setup();
    const triggers = new ObjectLayerRef("Triggers");

    selection.selectVoxelLayer("Tower");
    keyboard.press("KeyF");
    selection.current = triggers;
    keyboard.press("KeyF");
    selection.reconcile([]);
    keyboard.press("KeyF");

    const [tower, objects, everything] = framed;
    assert.deepEqual([tower?.min.toArray(), tower?.max.toArray()], [[4, 3, 2], [5, 4, 3]]);
    assert.ok(objects !== null && objects.min.x >= 20);
    assert.deepEqual(objects, layers.bounds(triggers));
    assert.deepEqual(
      [everything?.min.toArray(), everything?.max.toArray()],
      [[0, 0, 0], [5, 4, 3]]
    );
  });

  test("view toggles stay unbound until a shortcut is assigned", () => {
    const { keyboard, view } = setup();
    assert.equal(keyboard.press("Digit1"), false);

    keyboard.settings.assign("view.grid", ["Digit1"]);
    keyboard.settings.assign("view.inspector", ["Digit2"]);
    keyboard.press("Digit1");
    keyboard.press("Digit2");
    keyboard.press("Digit2");

    assert.equal(view.settings.grid, false);
    assert.equal(view.settings.inspector, "wireframe");
  });
});
