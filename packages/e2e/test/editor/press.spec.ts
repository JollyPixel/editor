// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";

// Import Internal Dependencies
import type { Point } from "../../src/browser/pointer.ts";
import { hoverAt } from "../../src/editor/press.ts";

function createTarget() {
  const hovered: unknown[] = [];
  const target: Pick<Locator, "boundingBox" | "hover"> = {
    boundingBox: async() => {
      return {
        x: 100,
        y: 50,
        width: 200,
        height: 80
      };
    },
    hover: async(options) => {
      hovered.push(options?.position);
    }
  };

  return {
    hovered,
    hover: (point: Point) => hoverAt({} as Page, point, target as Locator)
  };
}

describe("hoverAt", () => {
  it("hovers the target at the point, relative to its corner", async() => {
    const { hovered, hover } = createTarget();

    await hover({ x: 100, y: 50 });
    await hover({ x: 120, y: 90 });

    assert.deepEqual(hovered, [
      { x: 0, y: 0 },
      { x: 20, y: 40 }
    ]);
  });

  it("refuses a point outside the target without waiting for it", async() => {
    const { hovered, hover } = createTarget();

    for (const point of [
      { x: 120, y: 39 },
      { x: 99, y: 60 },
      { x: 300, y: 60 },
      { x: 120, y: 130 }
    ]) {
      await assert.rejects(hover(point), /is outside its 200x80 target/);
    }
    assert.deepEqual(hovered, []);
  });
});
