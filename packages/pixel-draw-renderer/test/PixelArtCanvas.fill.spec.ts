// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createCanvas,
  readCells,
  type Texel
} from "./helpers/canvas.ts";
import {
  BLACK,
  GREEN,
  RED,
  WHITE
} from "./helpers/colors.ts";
import {
  freeData,
  makeRect,
  stackedData
} from "./helpers/uv/map.ts";

function createFillCanvas() {
  return createCanvas({
    defaultMode: "fill",
    brush: { color: "#ff0000", secondaryColor: "#00ff00" }
  });
}

describe("PixelArtCanvas fill", () => {
  test("floods the clicked region at once, in the color of the button", () => {
    const { commands, paint, press, move, release, cells } = createFillCanvas();
    paint(BLACK, [2, 2], [3, 2], [5, 5]);
    press([2, 2]);
    move([5, 5]);
    release();
    assert.equal(cells(RED), "2,2 3,2");
    press([5, 5], 2);
    release();
    assert.deepEqual([cells(RED), cells(GREEN)], ["2,2 3,2", "5,5"]);
    assert.deepEqual(commands.map(({ action }) => action), ["stroke", "stroke", "stroke"]);
  });

  test("global recolors every matching pixel, keeping the setting across modes", () => {
    const { manager, commands, paint, press, cells } = createFillCanvas();
    assert.deepEqual([manager.tools.fill.global, manager.tools.fill.uvClip], [false, false]);
    manager.tools.fill.global = true;
    manager.mode = "paint";
    manager.mode = "fill";
    assert.equal(manager.tools.fill.global, true);

    paint(BLACK, [2, 2], [6, 6]);
    commands.length = 0;
    press([2, 2]);
    assert.equal(cells(RED), "2,2 6,6");
    press([2, 2]);
    assert.deepEqual(commands, [
      { action: "global-fill", metadata: { fromColor: BLACK, toColor: RED } }
    ]);
    manager.undo();
    assert.equal(cells(BLACK), "2,2 6,6");
    manager.redo();
    assert.equal(cells(RED), "2,2 6,6");
    assert.deepEqual(commands.map(readCells), ["", "2,2 6,6", "2,2 6,6"]);
    press([2, 2], 2);
    assert.equal(cells(GREEN), "2,2 6,6");
  });
});

describe("PixelArtCanvas fill clipped to UV slots", () => {
  const net = {
    ...freeData("net", { front: makeRect(1, 1, 2), back: makeRect(5, 1, 2) }),
    state: "unfolded"
  } as const;

  test("fills the slots under the seed, or everything around the slots", () => {
    const cases: [string, Parameters<typeof stackedData>[], Texel, string][] = [
      ["one slot", [["slot", makeRect(2, 2, 2)]], [3, 3], "2,2 3,2 2,3 3,3"],
      ["overlapping slots", [["left", makeRect(1, 1, 3, 1)], ["right", makeRect(3, 1, 3, 1)]], [3, 1],
        "1,1 2,1 3,1 4,1 5,1"],
      [
        "one of two overlapping slots",
        [["left", makeRect(1, 1, 3, 1)], ["right", makeRect(3, 1, 3, 1)]],
        [1, 1],
        "1,1 2,1 3,1"
      ]
    ];
    for (const global of [false, true]) {
      for (const [name, regions, seed, expected] of cases) {
        const { manager, commands, press, cells } = createFillCanvas();
        manager.tools.fill.uvClip = true;
        manager.tools.fill.global = global;
        for (const region of regions) {
          manager.uv.restore(stackedData(...region));
        }
        commands.length = 0;
        press(seed);
        assert.equal(cells(RED), expected, name);
        assert.deepEqual(commands.map(({ action }) => action), ["stroke"], name);
        manager.undo();
        assert.equal(cells(RED), "", name);
      }

      const { manager, press, cells } = createFillCanvas();
      manager.tools.fill.uvClip = true;
      manager.tools.fill.global = global;
      manager.uv.restore(net);
      press([7, 7]);
      assert.equal(cells(WHITE), "1,1 2,1 5,1 6,1 1,2 2,2 5,2 6,2");
    }
  });

  test("changes nothing when off or without regions", () => {
    const left = stackedData("left", makeRect(1, 1, 3, 1));
    for (const [uvClip, regions] of [[true, []], [false, [left]]] as const) {
      for (const [global, action] of [[false, "stroke"], [true, "global-fill"]] as const) {
        const { manager, commands, press, cells } = createFillCanvas();
        Object.assign(manager.tools.fill, { uvClip, global });
        for (const region of regions) {
          manager.uv.restore(region);
        }
        press([1, 1]);
        assert.equal(cells(WHITE), "");
        assert.equal(commands.at(-1)?.action, action);
      }
    }
  });
});
