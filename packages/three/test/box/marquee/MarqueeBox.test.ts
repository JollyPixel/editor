// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { MarqueeBox } from "#src/index.ts";
import { watchDisposal } from "../../fixtures/disposal.ts";

describe("MarqueeBox", () => {
  describe("constructor", () => {
    test("falls back on the documented defaults", () => {
      const marquee = new MarqueeBox();
      const { edges } = marquee;

      assert.equal(marquee.type, "MarqueeBox");
      assert.deepEqual(marquee.size.toArray(), [1, 1, 1]);
      assert.deepEqual(marquee.position.toArray(), [0, 0, 0]);
      assert.equal(edges.width, 2);
      assert.equal(edges.dashLength, 0.5);
      assert.equal(edges.ratio, 0.5);
      assert.equal(edges.speed, 1.5);
      assert.deepEqual(
        edges.colors.map((color) => color.getHexString()),
        ["ffffff", "000000"]
      );
      assert.equal(edges.xray, false);
    });

    test("anchors the box at its min corner", () => {
      const marquee = new MarqueeBox({
        position: { x: 2, y: 1, z: -3 },
        size: { x: 4, y: 3, z: 2 }
      });

      assert.equal(marquee.min, marquee.position);
      assert.deepEqual(marquee.min.toArray(), [2, 1, -3]);
      assert.ok(marquee.edges.geometry.boundingBox);
      assert.deepEqual(
        marquee.edges.geometry.boundingBox.max.toArray(),
        [4, 3, 2]
      );
    });

    test("forwards the style to its edges", () => {
      const marquee = new MarqueeBox({
        width: 4,
        dashLength: 2,
        ratio: 0.25,
        speed: 0,
        colors: ["#ff0000", "#0000ff"],
        xray: true
      });
      const { edges } = marquee;

      assert.equal(edges.width, 4);
      assert.equal(edges.dashLength, 2);
      assert.equal(edges.ratio, 0.25);
      assert.equal(edges.speed, 0);
      assert.deepEqual(
        edges.colors.map((color) => color.getHexString()),
        ["ff0000", "0000ff"]
      );
      assert.equal(edges.xray, true);
    });

    test("reads the static defaults when each instance is built", () => {
      const { speed } = MarqueeBox.Defaults;
      MarqueeBox.Defaults.speed = 3;

      try {
        assert.equal(new MarqueeBox().edges.speed, 3);
      }
      finally {
        MarqueeBox.Defaults.speed = speed;
      }
    });
  });

  describe("dispose", () => {
    test("disposes its edges once", () => {
      const marquee = new MarqueeBox();
      const disposals = watchDisposal(
        marquee.edges.geometry,
        marquee.edges.material
      );

      marquee.dispose();
      marquee.dispose();

      assert.deepEqual(disposals, [1, 1]);
    });
  });
});
