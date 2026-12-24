// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createPixelReconciler,
  narrowPixelCommand,
  pixelCommandKeys
} from "#src/network/client.ts";
import type { PixelWireCommand } from "#src/network/protocol/types.ts";
import {
  command,
  gray,
  packed,
  RED,
  stackedRegion,
  wholeCanvasCommands
} from "../../fixtures/commands.ts";
import { readCalls } from "../../helpers/mock.ts";

// CONSTANTS
const kStroke = command("stroke", {
  color: gray(0),
  positions: [{ x: 1, y: 2 }, { x: 3, y: 4 }]
});
const kDeleted = command("uv-region-deleted", { id: "r1" });
const kStateChanged = command("uv-region-state-changed", { region: stackedRegion("r1") });

describe("pixelCommandKeys", () => {
  test("names what a command writes, or null when it has no fixed set", () => {
    const cases: [PixelWireCommand, string[] | null][] = [
      [packed(kStroke), ["1,2", "3,4"]],
      [command("select-edit", { positions: [{ x: 0, y: 5 }], colors: [gray(9)] }), ["0,5"]],
      [
        command("uv-region-moved", { id: "r1", face: "top", rect: { x: 0, y: 0, width: 1, height: 1 } }),
        ["[\"r1\",\"top\"]"]
      ],
      [command("palette-color-changed", { index: 3, color: RED }), ["palette:3"]],
      [command("uv-net-deleted", { id: "caps" }), ["uv-net:caps"]],
      [command("uv-net-default-changed", { id: null }), ["uv-net-default"]],
      [
        command("normal-map-defaults-patched", { patch: { strength: 1, invert: true } }),
        ["normal-map:defaults:strength", "normal-map:defaults:invert"]
      ],
      [command("normal-map-zone-deleted", { regionId: "r1" }), ["normal-map:zone:r1"]],
      [kDeleted, null],
      ...wholeCanvasCommands().map((each): [PixelWireCommand, null] => [each, null])
    ];
    for (const [sent, keys] of cases) {
      assert.deepEqual(pixelCommandKeys(sent), keys, sent.action);
    }
    assert.deepEqual(
      pixelCommandKeys(kStateChanged),
      [null, "front", "back", "left", "right", "top", "bottom"].map((slot) => JSON.stringify(["r1", slot]))
    );
  });
});

describe("createPixelReconciler", () => {
  test("narrows painted entries by index, and no other command", () => {
    assert.deepEqual(narrowPixelCommand(packed(kStroke), [1])?.metadata, {
      color: gray(0),
      xy: [3, 4]
    });
    assert.equal(narrowPixelCommand(kStateChanged, [0]), null);
  });

  test("replays unpacked, and reverts in place unless a command covers the whole buffer", () => {
    const replayPendingCommand = mock.fn<(replayed: unknown) => void>();
    const reconciler = createPixelReconciler({ replayPendingCommand });

    assert.equal(reconciler.replay(packed(kStroke)), true);
    assert.deepEqual(readCalls(replayPendingCommand), [[kStroke]]);
    assert.equal(reconciler.revert([packed(kStroke), kDeleted]), true);
    for (const structural of wholeCanvasCommands()) {
      assert.equal(reconciler.revert([kStroke, structural]), false, structural.action);
    }
  });
});
