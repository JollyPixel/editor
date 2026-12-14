// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockNet } from "#src/model/uv/BlockNet.ts";
import {
  netSize,
  spaceWith
} from "../../helpers/blockNets.ts";

// CONSTANTS
const kNet = netSize(BlockNet.create());
const kTexture = {
  x: kNet.x * 2,
  y: kNet.y * 2
};

describe("BlockNet", () => {
  test("unfolds the six faces of a net at the texture origin by default", () => {
    assert.equal(BlockNet.create().state, "unfolded");
    assert.ok(kNet.x > 0 && kNet.y > 0);
  });

  test("places a net at the given origin", () => {
    const bounds = BlockNet.bounds(BlockNet.create({ x: 32, y: 16 }));

    assert.deepEqual(bounds, { x: 32, y: 16, width: kNet.x, height: kNet.y });
  });

  test("measures the free space around every block but the excluded one", () => {
    const space = BlockNet.spaceAround(kTexture, [
      { id: "a", uv: BlockNet.create() },
      { id: "b", uv: BlockNet.create({ x: kNet.x, y: 0 }) }
    ], "b");

    assert.equal(space.isFree(BlockNet.bounds(BlockNet.create())), false);
    assert.equal(space.isFree(BlockNet.bounds(BlockNet.create({ x: kNet.x, y: 0 }))), true);
  });

  test("places the next net at the texture origin when empty", () => {
    assert.deepEqual(BlockNet.next(spaceWith(kTexture)), BlockNet.create());
  });

  test("places the next net in the first free cell, row by row", () => {
    assert.deepEqual(
      BlockNet.next(spaceWith(kTexture, BlockNet.create())),
      BlockNet.create({ x: kNet.x, y: 0 })
    );
  });

  test("fills a gap left by a removed block", () => {
    const space = spaceWith(kTexture, BlockNet.create(), BlockNet.create({ x: 0, y: kNet.y }));

    assert.deepEqual(BlockNet.next(space), BlockNet.create({ x: kNet.x, y: 0 }));
  });

  test("gives a plane one cell for its single top face", () => {
    const net = BlockNet.create({ x: 8, y: 4 }, { type: "plane" });

    assert.ok(net.state === "unfolded");
    assert.deepEqual(Object.keys(net.faces), ["top"]);
    assert.deepEqual(BlockNet.bounds(net), { x: 8, y: 4, width: 16, height: 16 });
  });

  test("keeps a reshaped net where the old one started while it stays free and inside the texture", () => {
    const others = spaceWith(kTexture, BlockNet.create({ x: kNet.x, y: 0 }));
    const plane = { type: "plane" } as const;
    const box = { type: "box" } as const;

    assert.deepEqual(
      BlockNet.reshaped(BlockNet.create(BlockNet.ORIGIN, plane), plane, box, others),
      BlockNet.create()
    );
    assert.deepEqual(
      BlockNet.reshaped(BlockNet.create({ x: 0, y: kNet.y }), box, plane, others),
      BlockNet.create({ x: 0, y: kNet.y }, plane)
    );
  });

  test("moves a reshaped net to the first free cell when it would overlap or leave the texture", () => {
    const others = spaceWith(kTexture, BlockNet.create({ x: kNet.x, y: 0 }));
    const plane = { type: "plane" } as const;
    const box = { type: "box" } as const;

    assert.deepEqual(
      BlockNet.reshaped(BlockNet.create({ x: kNet.x - 16, y: 0 }, plane), plane, box, others),
      BlockNet.create()
    );

    const nearEdge = BlockNet.create({ x: kTexture.x - 16, y: kNet.y }, plane);
    assert.deepEqual(BlockNet.reshaped(nearEdge, plane, box, others), BlockNet.create());
  });

  test("keeps a reshaped net where the old one started when no free cell is left", () => {
    const full = spaceWith(kNet, BlockNet.create());
    const plane = { type: "plane" } as const;
    const origin = { x: 16, y: 0 };

    assert.deepEqual(
      BlockNet.reshaped(BlockNet.create(origin, plane), plane, { type: "box" }, full),
      BlockNet.create(origin)
    );
  });

  test("stacks every face of a round shape on one cell", () => {
    const net = BlockNet.create({ x: 16, y: 0 }, { type: "cylinder", sides: 3 });
    const cell = { x: 16, y: 0, width: 16, height: 16 };

    assert.deepEqual(net, {
      state: "stacked",
      rect: cell,
      faces: {
        "side-0": cell,
        "side-1": cell,
        "side-2": cell,
        top: cell,
        bottom: cell
      },
      activeFaces: ["side-0", "side-1", "side-2", "top", "bottom"]
    });
  });

  describe("when only the sides change", () => {
    const kTexture64 = { x: 64, y: 64 };

    function cone(
      sides: number
    ) {
      return { type: "cone" as const, sides };
    }

    function cell(
      x: number,
      y = 0
    ) {
      return { x, y, width: 16, height: 16 };
    }

    function triangle(
      rect: ReturnType<typeof cell>
    ) {
      return {
        shape: "compound" as const,
        rect,
        parts: [
          {
            shape: "triangle" as const,
            rect: { x: 0, y: 0, width: 0.5, height: 1 },
            corner: "bottom-right" as const
          },
          {
            shape: "triangle" as const,
            rect: { x: 0.5, y: 0, width: 0.5, height: 1 },
            corner: "bottom-left" as const
          }
        ]
      };
    }

    test("gives a cone's sides triangle cells pointing up and keeps its base a rectangle", () => {
      const net = BlockNet.create(BlockNet.ORIGIN, cone(3));

      assert.deepEqual(net.faces, {
        "side-0": triangle(cell(0)),
        "side-1": triangle(cell(0)),
        "side-2": triangle(cell(0)),
        bottom: cell(0)
      });
    });

    test("a stacked region gains and loses side faces on its one cell", () => {
      const space = spaceWith(kTexture64);
      const stacked = BlockNet.create(BlockNet.ORIGIN, cone(3));

      assert.deepEqual(
        BlockNet.reshaped(stacked, cone(3), cone(4), space),
        BlockNet.create(BlockNet.ORIGIN, cone(4))
      );

      const focused = { ...stacked, stackedFace: "side-2" };
      const grown = BlockNet.reshaped(focused, cone(3), cone(4), space);
      assert.equal(Reflect.get(grown, "stackedFace"), "side-2");
      assert.equal("stackedFace" in BlockNet.reshaped(focused, cone(3), cone(2), space), false);
    });

    test("leaves a torus layout untouched when only its ring sides or thickness change", () => {
      const torus = { type: "torus" as const, sides: 3, ringSides: 6, thickness: 0.35 };
      const layout = BlockNet.create(BlockNet.ORIGIN, torus);
      const space = spaceWith(kTexture64);

      const reshaped = { ...torus, ringSides: 12, thickness: 0.6 };
      assert.deepEqual(BlockNet.reshaped(layout, torus, reshaped, space), layout);
    });

    test("an unfolded region keeps its cells, adds new sides in free space and drops removed ones", () => {
      const others = spaceWith(kTexture64, { state: "stacked", rect: cell(48) });
      const unfolded = {
        state: "unfolded" as const,
        faces: {
          "side-0": cell(0),
          "side-1": cell(16),
          "side-2": cell(32),
          bottom: cell(0, 16)
        },
        activeFaces: ["side-0", "side-1", "side-2", "bottom"]
      };

      assert.deepEqual(BlockNet.reshaped(unfolded, cone(3), cone(4), others), {
        ...unfolded,
        faces: { ...unfolded.faces, "side-3": triangle(cell(16, 16)) },
        activeFaces: ["side-0", "side-1", "side-2", "side-3", "bottom"]
      });
      assert.deepEqual(BlockNet.reshaped(unfolded, cone(3), cone(2), others), {
        ...unfolded,
        faces: { "side-0": cell(0), "side-1": cell(16), bottom: cell(0, 16) },
        activeFaces: ["side-0", "side-1", "bottom"]
      });
    });
  });

  test("falls back to the texture origin once the texture is full", () => {
    const space = spaceWith(
      kTexture,
      BlockNet.create(),
      BlockNet.create({ x: kNet.x, y: 0 }),
      BlockNet.create({ x: 0, y: kNet.y }),
      BlockNet.create({ x: kNet.x, y: kNet.y })
    );

    assert.deepEqual(BlockNet.next(space), BlockNet.create());
  });
});
