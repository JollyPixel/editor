// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  UVLayoutData,
  Vec2
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { BlockShape } from "#src/model/shape/BlockShape.ts";
import type {
  BlockShapeJSON,
  Vector3JSON
} from "#src/model/types.ts";
import { BlockNet } from "#src/model/uv/BlockNet.ts";
import { TextureSpace } from "#src/model/uv/TextureSpace.ts";

// CONSTANTS
const kPlane = { type: "plane" } as const;
const kNetBounds = BlockNet.bounds(BlockNet.create());
const kNet = { x: kNetBounds.width, y: kNetBounds.height };
const kTexture = { x: kNet.x * 2, y: kNet.y * 2 };
const kRight = { x: kNet.x, y: 0 };
const kBelow = { x: 0, y: kNet.y };

function spaceWith(
  size: Vec2,
  ...origins: Vec2[]
): TextureSpace {
  return new TextureSpace(size, origins.map((origin) => BlockNet.bounds(BlockNet.create(origin))));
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
  const half = { y: 0, width: 0.5, height: 1 };

  return {
    shape: "compound" as const,
    rect,
    parts: [
      { shape: "triangle" as const, rect: { x: 0, ...half }, corner: "bottom-right" as const },
      { shape: "triangle" as const, rect: { x: 0.5, ...half }, corner: "bottom-left" as const }
    ]
  };
}

function cone(
  sides: number
) {
  return { type: "cone" as const, sides };
}

describe("BlockNet.create", () => {
  test("unfolds the faces of a box or plane from the given origin", () => {
    const plane = BlockNet.create({ x: 8, y: 4 }, kPlane);

    assert.equal(BlockNet.create().state, "unfolded");
    assert.deepEqual(BlockNet.bounds(BlockNet.create({ x: 32, y: 16 })), { ...kNetBounds, x: 32, y: 16 });
    assert.equal(plane.state, "unfolded");
    assert.deepEqual(plane.faces, { top: cell(8, 4) });
  });

  test("stacks every face of a round shape on one cell, a cone's sides as triangles pointing up", () => {
    const rect = cell(16);
    const origin = { x: 16, y: 0 };

    assert.deepEqual(BlockNet.create(origin, { type: "cylinder", sides: 3 }), {
      state: "stacked",
      rect,
      faces: { "side-0": rect, "side-1": rect, "side-2": rect, top: rect, bottom: rect },
      activeFaces: ["side-0", "side-1", "side-2", "top", "bottom"]
    });
    assert.deepEqual(BlockNet.create(origin, cone(3)).faces, {
      "side-0": triangle(rect),
      "side-1": triangle(rect),
      "side-2": triangle(rect),
      bottom: rect
    });
  });
});

describe("BlockNet in a texture", () => {
  test("places the next net in the first free cell, row by row, or at the origin once full", () => {
    const corner = { x: kNet.x, y: kNet.y };
    const cases: [taken: Vec2[], origin: Vec2][] = [
      [[], BlockNet.ORIGIN],
      [[BlockNet.ORIGIN], kRight],
      [[BlockNet.ORIGIN, kBelow], kRight],
      [[BlockNet.ORIGIN, kRight, kBelow, corner], BlockNet.ORIGIN]
    ];
    for (const [taken, origin] of cases) {
      assert.deepEqual(BlockNet.next(spaceWith(kTexture, ...taken)), BlockNet.create(origin));
    }
  });

  test("measures the free space around every block but the excluded one", () => {
    const space = BlockNet.spaceAround(kTexture, [
      { id: "a", uv: BlockNet.create() },
      { id: "b", uv: BlockNet.create(kRight) }
    ], "b");

    assert.equal(space.isFree(kNetBounds), false);
    assert.equal(space.isFree({ ...kNetBounds, ...kRight }), true);
  });

  test("doubles the shorter side of a texture, a square one's width", () => {
    assert.deepEqual(new TextureSpace({ x: 16, y: 16 }).grown().size, { x: 32, y: 16 });
    assert.deepEqual(new TextureSpace({ x: 32, y: 16 }).grown().size, { x: 32, y: 32 });
  });

  test("places several nets, growing the texture up to its maximum, then sharing the origin", () => {
    const boxes = [BlockShape.box, BlockShape.box];
    const cases: [texture: Vec2, max: number, textureSize: Vec2, origins: Vec2[], shared: boolean][] = [
      [kTexture, kTexture.x, kTexture, [kRight, kBelow], false],
      [kNet, kTexture.y, kTexture, [kRight, kBelow], false],
      [kNet, kNet.y, kNet, [BlockNet.ORIGIN, BlockNet.ORIGIN], true]
    ];
    for (const [texture, max, textureSize, origins, shared] of cases) {
      assert.deepEqual(BlockNet.place(boxes, spaceWith(texture, BlockNet.ORIGIN), max), {
        textureSize,
        nets: origins.map((origin) => {
          return {
            uv: BlockNet.create(origin),
            bounds: { ...kNetBounds, ...origin },
            shared
          };
        })
      });
    }
  });
});

describe("BlockNet.reshaped", () => {
  test("keeps a net where the old one started unless it overlaps or leaves the texture", () => {
    const { box } = BlockShape;
    const others = spaceWith(kTexture, kRight);
    const full = spaceWith(kNet, BlockNet.ORIGIN);
    const inset = { x: 16, y: 0 };
    const cases: [from: BlockShapeJSON, start: Vec2, to: BlockShapeJSON, space: TextureSpace, end: Vec2][] = [
      [kPlane, BlockNet.ORIGIN, box, others, BlockNet.ORIGIN],
      [box, kBelow, kPlane, others, kBelow],
      [kPlane, { x: kNet.x - 16, y: 0 }, box, others, BlockNet.ORIGIN],
      [kPlane, { x: kTexture.x - 16, y: kNet.y }, box, others, BlockNet.ORIGIN],
      [kPlane, inset, box, full, inset]
    ];
    for (const [from, start, to, space, end] of cases) {
      assert.deepEqual(
        BlockNet.reshaped(BlockNet.create(start, from), from, to, space),
        BlockNet.create(end, to)
      );
    }
  });

  test("a stacked region gains and loses side faces on its cell, keeping the focus on a kept face", () => {
    const space = new TextureSpace({ x: 64, y: 64 });
    const focused = { ...BlockNet.create(BlockNet.ORIGIN, cone(3)), stackedFace: "side-2" };
    const torus = { type: "torus" as const, sides: 3, ringSides: 6, thickness: 0.35 };
    const ring = BlockNet.create(BlockNet.ORIGIN, torus);

    assert.deepEqual(
      BlockNet.reshaped(focused, cone(3), cone(4), space),
      { ...BlockNet.create(BlockNet.ORIGIN, cone(4)), stackedFace: "side-2" }
    );
    assert.deepEqual(
      BlockNet.reshaped(focused, cone(3), cone(2), space),
      BlockNet.create(BlockNet.ORIGIN, cone(2))
    );
    assert.deepEqual(
      BlockNet.reshaped(ring, torus, { ...torus, ringSides: 12, thickness: 0.6 }, space),
      ring
    );
  });

  test("an unfolded region keeps its cells, adds new sides in free space and drops removed ones", () => {
    const space = new TextureSpace({ x: 64, y: 64 }, [cell(48)]);
    const faces = {
      "side-0": cell(0),
      "side-1": cell(16),
      "side-2": cell(32),
      bottom: cell(0, 16)
    };
    const { "side-2": _removed, ...kept } = faces;
    const unfolded = { state: "unfolded" as const, faces, activeFaces: Object.keys(faces) };

    assert.deepEqual(BlockNet.reshaped(unfolded, cone(3), cone(5), space), {
      state: "unfolded",
      faces: { ...faces, "side-3": triangle(cell(16, 16)), "side-4": triangle(cell(32, 16)) },
      activeFaces: ["side-0", "side-1", "side-2", "side-3", "side-4", "bottom"]
    });
    assert.deepEqual(BlockNet.reshaped(unfolded, cone(3), cone(2), space), {
      state: "unfolded",
      faces: kept,
      activeFaces: Object.keys(kept)
    });
    assert.deepEqual(
      BlockNet.reshaped({ state: "unfolded", faces: { top: cell(0) } }, cone(3), cone(4), space),
      BlockNet.create(BlockNet.ORIGIN, cone(4))
    );
  });
});

describe("BlockNet.resized", () => {
  const kUnit = { x: 1, y: 1, z: 1 };
  const kWide = { x: 2, y: 1, z: 1 };
  const kEmpty = new TextureSpace({ x: 256, y: 256 });

  test("scales free faces in place at the density they had, to whole pixels of at least one", () => {
    const cases: [faces: UVLayoutData["faces"], from: Vector3JSON, to: Vector3JSON, resized: object][] = [
      [
        { front: { x: 0, y: 0, width: 24, height: 8 } },
        { x: 1.5, y: 0.5, z: 1 },
        { x: 3, y: 1, z: 1 },
        { front: { x: 0, y: 0, width: 48, height: 16 } }
      ],
      [
        { front: { ...cell(0), rotation: 1 }, top: cell(40, 8) },
        kUnit,
        { x: 1, y: 2, z: 1 },
        { front: { x: 0, y: 0, width: 32, height: 16, rotation: 1 }, top: cell(40, 8) }
      ],
      [
        { front: { x: 0, y: 0, width: 3, height: 10 } },
        kUnit,
        { x: 0.1, y: 1.26, z: 1 },
        { front: { x: 0, y: 0, width: 1, height: 13 } }
      ],
      [
        { "side-0": cell(0), top: cell(16), lid: cell(32) },
        kUnit,
        { x: 2, y: 3, z: 1 },
        {
          "side-0": { x: 0, y: 0, width: 24, height: 48 },
          top: { x: 16, y: 0, width: 32, height: 16 },
          lid: cell(32)
        }
      ],
      [{ front: cell(0) }, { x: 0, y: 1, z: 1 }, { x: 2, y: 2, z: 1 }, { front: { ...cell(0), height: 32 } }]
    ];
    for (const [faces = {}, from, to, resized] of cases) {
      assert.deepEqual(BlockNet.resized({ state: "free", faces }, from, to, kEmpty), {
        state: "free",
        faces: resized,
        activeFaces: Object.keys(faces)
      });
    }
  });

  test("scales an unfolded net along each face's axes and packs it again where it started", () => {
    const origin = { x: 16, y: 32 };
    const resized = BlockNet.resized(BlockNet.create(origin), kUnit, kWide, kEmpty);

    assert.equal(resized.state, "unfolded");
    assert.partialDeepStrictEqual(BlockNet.bounds(resized), origin);
    const widths = { front: 32, back: 32, left: 16, right: 16, top: 32, bottom: 32 };
    for (const [slot, width] of Object.entries(widths)) {
      assert.partialDeepStrictEqual(resized.faces[slot], { width, height: 16 }, slot);
    }
  });

  test("returns the same layout when it is stacked or no face changes size", () => {
    const stacked = BlockNet.create(BlockNet.ORIGIN, cone(3));
    const net = BlockNet.create();

    assert.equal(BlockNet.resized(stacked, kUnit, kWide, kEmpty), stacked);
    assert.equal(BlockNet.resized(net, kUnit, { x: 1.01, y: 1, z: 1 }, kEmpty), net);
  });

  test("moves a grown net that would overlap to free space, or keeps it in place when there is none", () => {
    const roomy = spaceWith({ x: kNet.x * 4, y: kNet.y * 4 }, kRight);
    const moved = BlockNet.resized(BlockNet.create(), kUnit, kWide, roomy);
    const stuck = BlockNet.resized(BlockNet.create(), kUnit, kWide, spaceWith(kNet, BlockNet.ORIGIN));

    assert.ok(roomy.isFree(BlockNet.bounds(moved)));
    assert.partialDeepStrictEqual(moved.faces?.front, { width: 32, height: 16 });
    assert.partialDeepStrictEqual(BlockNet.bounds(stuck), { x: 0, y: 0 });
  });
});
