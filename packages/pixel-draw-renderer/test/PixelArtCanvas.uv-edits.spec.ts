// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PixelArtCanvas } from "#src/PixelArtCanvas.ts";
import { BLACK } from "./helpers/colors.ts";
import { createUvCanvas } from "./helpers/uv/canvas.ts";
import {
  freeData,
  makeRect,
  recordEvents,
  stackedData
} from "./helpers/uv/map.ts";

describe("PixelArtCanvas uv edits", () => {
  test("shortcuts turn, flip and delete the selected region", () => {
    const { manager, uv, commands } = createUvCanvas();
    const { shortcuts } = manager;
    const rect = makeRect(0, 0);
    const edits: [() => boolean, object][] = [
      [() => shortcuts.rotate("cw"), { ...rect, rotation: 1 }],
      [() => shortcuts.rotate("ccw"), rect],
      [() => shortcuts.flipHorizontal(), { ...rect, mirrored: true }],
      [() => shortcuts.flipVertical(), { ...rect, rotation: 2 }]
    ];
    for (const [edit, expected] of edits) {
      assert.equal(edit(), true);
      assert.deepEqual(uv.get("r1")?.slotGeometry("front"), expected);
    }
    assert.equal(shortcuts.selectAll(), false);
    assert.equal(shortcuts.delete(), true);
    assert.equal(uv.get("r1"), undefined);
    assert.deepEqual(commands.map(({ action }) => action), [
      "uv-region-rotated",
      "uv-region-rotated",
      "uv-region-mirrored",
      "uv-region-mirrored",
      "uv-region-deleted"
    ]);
  });

  test("mirrorable: false refuses the flips", () => {
    const { manager, commands } = createUvCanvas({ uv: { mirrorable: false } });
    assert.equal(manager.shortcuts.flipHorizontal(), false);
    assert.equal(manager.shortcuts.flipVertical(), false);
    assert.deepEqual(commands, []);
  });

  test("a turn sends the whole region, or only its free slot, and undoes", () => {
    const stacked = stackedData("r1", makeRect(0, 0, 4, 2));
    const free = freeData("r1", { front: makeRect(0, 0, 4, 2), top: makeRect(0, 4, 4, 2) });
    const cases: [string, (canvas: PixelArtCanvas) => boolean, object][] = [
      [
        "uv-region-rotated",
        ({ shortcuts }) => shortcuts.rotate("cw"),
        { width: 2, height: 4, rotation: 1 }
      ],
      [
        "uv-region-mirrored",
        ({ shortcuts }) => shortcuts.flipHorizontal(),
        { width: 4, height: 2, mirrored: true }
      ]
    ];
    for (const [action, turn, geometry] of cases) {
      const { manager, uv, commands } = createUvCanvas();
      const peer = createUvCanvas();
      uv.restore(stacked);
      commands.length = 0;
      turn(manager);
      const region = { ...stacked, rect: { x: 0, y: 0, ...geometry } };
      assert.deepEqual(commands.splice(0), [{ action, metadata: { id: "r1", face: null, region } }]);
      manager.undo();
      assert.deepEqual(uv.get("r1")?.toJSON(), stacked);
      manager.redo();
      assert.deepEqual(uv.get("r1")?.toJSON(), region);

      uv.restore(free);
      peer.uv.restore(free);
      uv.select("r1", "top");
      commands.length = 0;
      peer.commands.length = 0;
      turn(manager);
      const turned = { x: 0, y: 4, ...geometry };
      assert.deepEqual(commands, [{ action, metadata: { id: "r1", face: "top", geometry: turned } }]);
      const depth = peer.manager.undoDepth();
      peer.manager.document.applyRemoteCommand(commands[0]);
      assert.deepEqual(peer.uv.get("r1")?.slotGeometry("top"), turned);
      assert.deepEqual(peer.uv.get("r1")?.slotGeometry("front"), free.faces.front);
      assert.deepEqual([peer.commands, peer.manager.undoDepth()], [[], depth]);
    }
  });

  test("a drag carrying a nested region undoes in one step, on a peer too", () => {
    const { manager, uv, commands, drag, bounds } = createUvCanvas();
    const peer = createUvCanvas();
    for (const map of [uv, peer.uv]) {
      map.restore(stackedData("inner", makeRect(1, 1, 2)));
    }
    uv.showAll = true;
    commands.length = 0;
    const depth = manager.undoDepth();
    function assertPlaced(
      x: number
    ): void {
      for (const command of commands.splice(0)) {
        peer.manager.document.applyRemoteCommand(command);
      }
      for (const read of [bounds, peer.bounds]) {
        assert.deepEqual([read(), read("inner")], [makeRect(x, x), makeRect(x + 1, x + 1, 2)]);
      }
    }
    manager.shortcuts.lineHeld = true;
    drag([0, 0], [2, 2]);
    manager.shortcuts.lineHeld = false;
    assertPlaced(2);
    assert.equal(manager.undoDepth(), depth + 1);
    manager.undo();
    assertPlaced(0);
    manager.redo();
    assertPlaced(2);
  });

  test("undoing a stack restores its faces without recreating the region", () => {
    const { manager, uv } = createUvCanvas();
    const free = freeData("r1", { front: makeRect(0, 0), top: makeRect(3, 3) });
    uv.restore(free);
    uv.applyState("r1", "stacked");
    const recreated = [recordEvents(uv, "region-created"), recordEvents(uv, "region-deleted")];
    manager.undo();
    assert.partialDeepStrictEqual(uv.get("r1")?.toJSON(), free);
    assert.deepEqual(recreated, [[], []]);
  });

  test("a delete in select mode erases pixels, not the selected region", () => {
    const { manager, uv, paint, drag, cells } = createUvCanvas();
    paint(BLACK, [2, 2]);
    manager.mode = "select";
    drag([2, 2], [3, 3]);
    manager.shortcuts.delete();
    assert.equal(cells(BLACK), "");
    assert.ok(uv.get("r1"));
  });
});
