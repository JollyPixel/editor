// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { marqueeShortcuts } from "../../../src/features/marquee/marqueeShortcuts.ts";
import { clipboardShortcuts } from "../../../src/features/placement/clipboardShortcuts.ts";
import { CellRegion } from "../../../src/features/placement/CellRegion.ts";
import { ToolStore } from "../../../src/state/index.ts";
import { PlacementSession } from "../../helpers/placement/PlacementSession.ts";
import {
  MOD,
  ShortcutSession
} from "../../helpers/shortcuts.ts";
import { cell } from "../../helpers/voxels.ts";

// CONSTANTS
const kFirstCell = CellRegion.spanning(cell(0, 0, 0), cell(0, 0, 0));

function setup() {
  const session = new PlacementSession();
  const { world, placement, map } = session;
  map.selection.selectVoxelLayer("Draft");
  const keys = new ShortcutSession();
  const tool = new ToolStore();
  keys.settings.bind(keys, {
    ...marqueeShortcuts({
      world,
      tool,
      selection: map.selection,
      placement
    }),
    ...clipboardShortcuts({
      placement,
      aimPoint: () => cell(9, 0, 9)
    })
  });

  return {
    session,
    placement,
    tool,
    keys
  };
}

describe("MarqueeShortcuts", () => {
  const removals = [
    ["Delete", {}, undefined],
    ["Backspace", {}, undefined],
    ["KeyX", MOD, 1]
  ] as const;

  for (const [code, init, copied] of removals) {
    test(`${code} removes a lifted region but leaves a template placement`, () => {
      const { session, placement, keys } = setup();

      session.placeHouse();
      keys.press(code, init);
      assert.equal(session.current.kind, "template");
      assert.equal(session.layer("Draft").voxelCount, 4);
      assert.equal(placement.clipboard.content?.voxelCount, undefined);

      placement.liftRegion("Draft", kFirstCell);
      keys.press(code, init);
      assert.equal(placement.placing, false);
      assert.equal(session.layer("Draft").voxelCount, 3);
      assert.equal(placement.clipboard.content?.voxelCount, copied);
    });
  }

  test("Mod+A lifts the whole selected voxel layer, a lifted region included", () => {
    const { session, placement, tool, keys } = setup();
    keys.press("KeyA", MOD);
    assert.equal(placement.placing, false);

    tool.current = "select";
    placement.liftRegion("Draft", kFirstCell);
    keys.press("KeyA", MOD);

    assert.equal(session.current.kind, "region");
    assert.equal(session.layer("Draft").voxelCount, 0);
    assert.deepEqual(session.current.bounds, {
      min: cell(0, 0, 0),
      size: cell(3, 2, 2)
    });
  });

  test("Mod+A leaves a template placement alone", () => {
    const { session, tool, keys } = setup();
    tool.current = "select";
    session.placeHouse();

    keys.press("KeyA", MOD);

    assert.equal(session.current.kind, "template");
  });
});
