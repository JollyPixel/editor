// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { PlacementClick } from "../../../src/features/placement/PlacementClick.ts";
import { PointerCapture } from "../../../src/state/PointerCapture.ts";
import { sceneActor } from "../../helpers/actors.ts";

describe("PlacementClick", () => {
  const cases = [
    [{}, 1],
    [{ placing: false }, 0],
    [{ captured: true }, 0],
    [{ hovering: false }, 0],
    [{ button: "right" }, 0],
    [{ key: "AltLeft" }, 0],
    [{ key: "ControlRight" }, 0]
  ] as const;

  test("commits a pending placement on a plain left press over the viewport only", () => {
    for (const [press, expected] of cases) {
      const { placing, hovering, button, captured, key } = {
        placing: true,
        hovering: true,
        button: "left",
        captured: false,
        key: "",
        ...press
      };
      const actor = sceneActor();
      Object.assign(actor.world, {
        input: {
          mouse: {
            hovering,
            wasJustPressed: (pressed: string) => pressed === button
          },
          keyboard: { isDown: (code: string) => code === key }
        }
      });
      const pointer = new PointerCapture();
      if (captured) {
        pointer.capture({});
      }
      let commits = 0;

      new PlacementClick(actor, {
        placement: {
          placing,
          commit: () => ++commits > 0
        },
        pointer
      }).update();

      assert.equal(commits, expected, JSON.stringify(press));
    }
  });
});
