// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { VoxelTransform } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { bindPlacementShortcuts } from "../../../src/features/placement/placementShortcuts.ts";
import { clipboardShortcuts } from "../../../src/features/placement/clipboardShortcuts.ts";
import type { HorizontalAxis } from "../../../src/scene/camera/EditorCamera.ts";
import { PlacementSession } from "../../helpers/placement/PlacementSession.ts";
import {
  MOD,
  ShortcutSession
} from "../../helpers/shortcuts.ts";
import { cell } from "../../helpers/voxels.ts";

function setup(
  rightAxis: HorizontalAxis = "x"
) {
  const session = new PlacementSession();
  const { placement } = session;
  const keys = new ShortcutSession();
  const release = bindPlacementShortcuts({
    keyboard: keys,
    keyBindings: keys.settings,
    placement,
    rightAxis: () => rightAxis
  });

  return {
    session,
    placement,
    keys,
    release,
    committed: () => session.layer("Ground").voxelCount > 0
  };
}

describe("PlacementShortcuts", () => {
  test("Enter and NumpadEnter commit the pending placement", () => {
    for (const code of ["Enter", "NumpadEnter"] as const) {
      const { session, placement, keys, committed } = setup();
      assert.equal(keys.press(code), false, code);

      session.placeHouse();
      keys.press(code, { repeat: true });
      keys.press(code, MOD);
      assert.equal(committed(), false, code);

      assert.equal(keys.press(code), true, code);
      assert.equal(committed(), true, code);
      assert.equal(placement.placing, false, code);
    }
  });

  test("leaves Enter to a focused button", () => {
    const { session, placement, keys } = setup();
    session.placeHouse();
    const button = document.createElement("button");
    button.addEventListener("keydown", (event) => keys.dispatch(event));

    button.dispatchEvent(new KeyboardEvent("keydown", { code: "Enter" }));

    assert.equal(placement.placing, true);
  });

  test("Escape and Q answer before lower-priority bindings, only while placing", () => {
    const { session, placement, keys } = setup();
    const fallbacks: string[] = [];
    keys.bind("Escape", () => {
      fallbacks.push("camera");
    });
    keys.bind("KeyQ", () => {
      fallbacks.push("brush");
    });
    session.placeHouse();

    keys.press("KeyQ");
    keys.press("Escape");
    assert.equal(placement.placing, false);
    assert.deepEqual(fallbacks, []);

    keys.press("KeyQ");
    keys.press("Escape");
    assert.equal(keys.press("KeyH"), false);
    assert.deepEqual(fallbacks, ["brush", "camera"]);
  });

  test("Q and E turn the placement like the rotate buttons", () => {
    const { session, keys } = setup();
    session.placeHouse();

    keys.press("KeyQ");
    assert.equal(session.current.placement.transform.rotation, 1);

    keys.press("KeyE");
    keys.press("KeyE");
    assert.equal(session.current.placement.transform.rotation, 3);
  });

  test("V mirrors along Y and H along the camera's right axis", () => {
    const { session, keys } = setup("z");
    session.placeHouse();

    keys.press("KeyV");
    keys.press("KeyH");

    assert.ok(session.current.placement.transform.equals(
      new VoxelTransform({ flipY: true }).followedBy(new VoxelTransform({ flipZ: true }))
    ));
  });

  test("stops listening once disposed", () => {
    const { session, placement, keys, release } = setup();
    session.placeHouse();

    release();
    keys.press("Enter");
    keys.press("Escape");
    keys.press("KeyQ");

    assert.equal(placement.placing, true);
    assert.equal(session.current.placement.transform, VoxelTransform.Identity);
  });
});

describe("ClipboardShortcuts", () => {
  test("Mod+C and Mod+V answer only with something floating or copied", () => {
    const session = new PlacementSession();
    const { placement } = session;
    const keys = new ShortcutSession();
    keys.settings.bind(keys, clipboardShortcuts({
      placement,
      aimPoint: () => cell(4, 1, -2)
    }));

    assert.equal(keys.press("KeyC", MOD), false);
    assert.equal(keys.press("KeyV", MOD), false);

    session.placeHouse();
    keys.press("KeyC");
    assert.equal(placement.clipboard.content, null);
    assert.equal(keys.press("KeyC", MOD), true);

    keys.press("KeyV");
    keys.press("KeyV", { ...MOD, shiftKey: true });
    assert.equal(session.current.kind, "template");
    assert.equal(keys.press("KeyV", MOD), true);
    assert.equal(session.current.kind, "copy");
    assert.deepEqual(session.current.placement.position, cell(4, 1, -2));
  });
});
