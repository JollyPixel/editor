// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  VoxelRotation,
  type VoxelRotationStep
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  SelectionStore,
  VoxelLayerRef
} from "../../../../src/state/index.ts";
import { BrushStore } from "../../../../src/state/BrushStore.ts";
import {
  brushResizeShortcuts,
  brushShortcuts
} from "../../../../src/features/painting/interaction/brushShortcuts.ts";
import {
  MOD,
  ShortcutSession
} from "../../../helpers/shortcuts.ts";

function setup(
  previewRotation: VoxelRotationStep = VoxelRotation.None
) {
  const keys = new ShortcutSession();
  const brush = new BrushStore();
  const selection = new SelectionStore();
  selection.current = new VoxelLayerRef("Ground");
  keys.settings.bind(keys, brushShortcuts({
    brush,
    selection,
    rotation: () => (
      brush.rotationMode === "auto" ? previewRotation : brush.rotationMode
    )
  }));
  keys.settings.bind(keys, brushResizeShortcuts({
    brush,
    selection
  }), { repeat: true });

  return {
    brush,
    keys
  };
}

describe("BrushShortcuts", () => {
  test("G toggles the ghost block, once per plain press", () => {
    const { brush, keys } = setup();

    keys.press("KeyG", MOD);
    assert.equal(brush.ghost, false);

    keys.press("KeyG");
    keys.press("KeyG", { repeat: true });
    assert.equal(brush.ghost, true);

    keys.press("KeyG");
    assert.equal(brush.ghost, false);
  });

  test("the keys leave a suspended brush alone until it resumes", () => {
    const { brush, keys } = setup();
    brush.suspended = true;
    keys.press("KeyG");
    assert.equal(brush.ghost, false);

    brush.suspended = false;
    keys.press("KeyG");
    assert.equal(brush.ghost, true);
  });

  test("a held ] or [ keeps resizing the brush", () => {
    const { brush, keys } = setup();

    keys.press("BracketRight", { key: "]" });
    keys.press("BracketRight", { key: "]", repeat: true });
    keys.press("BracketRight", { key: "]", repeat: true });
    assert.equal(brush.size, 4);

    keys.press("BracketLeft", { key: "[", repeat: true });
    assert.equal(brush.size, 3);
  });

  test("Q and E start from the rotation the preview shows in auto, T goes back to it", () => {
    const { brush, keys } = setup(VoxelRotation.Deg180);

    keys.press("KeyQ");
    assert.equal(brush.rotationMode, VoxelRotation.CW90);

    keys.press("KeyE");
    keys.press("KeyE");
    assert.equal(brush.rotationMode, VoxelRotation.CCW90);

    keys.press("KeyT");
    assert.equal(brush.rotationMode, "auto");
  });

  test("V toggles Flip Y", () => {
    const { brush, keys } = setup();

    keys.press("KeyV");
    assert.equal(brush.flipY, true);
  });
});
