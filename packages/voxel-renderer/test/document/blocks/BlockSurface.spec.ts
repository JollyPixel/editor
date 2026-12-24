// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BlockRegistry,
  BlockSurface,
  type BlockSurfaceOptions
} from "../../../src/document/blocks/index.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";

describe("BlockSurface", () => {
  it("resolves the side and the cutoff from the alpha mode", () => {
    const opaque = { alphaMode: "opaque", side: "front", alphaCutoff: 0, materialGroup: undefined };
    const cases: [options: BlockSurfaceOptions, expected: object, occludes: boolean][] = [
      [{}, opaque, true],
      [{ side: "double", alphaCutoff: 1 }, { ...opaque, side: "double" }, true],
      [{ alphaMode: "blend" }, { ...opaque, alphaMode: "blend", side: "double" }, false],
      [{ alphaMode: "mask" }, { ...opaque, alphaMode: "mask", side: "double", alphaCutoff: 0.1 }, false],
      [
        { alphaMode: "mask", side: "front", alphaCutoff: 1, materialGroup: "gold" },
        { alphaMode: "mask", side: "front", alphaCutoff: 1, materialGroup: "gold" },
        false
      ]
    ];
    for (const [options, expected, occludes] of cases) {
      const surface = new BlockSurface(options);
      assert.deepEqual({ ...surface }, expected);
      assert.equal(surface.occludes, occludes);
      assert.ok(Object.isFrozen(surface));
    }
  });

  it("rejects an invalid surface at registration, a cutoff even outside mask mode", () => {
    for (const surface of [
      { alphaMode: "cutout" },
      { side: "back" },
      { alphaCutoff: -0.1 },
      { alphaCutoff: 1.1 },
      { alphaCutoff: NaN },
      { alphaCutoff: Infinity },
      { materialGroup: "" },
      { materialGroup: 42 }
    ]) {
      const [name] = Object.entries(surface).map(String);
      assert.throws(
        () => new BlockRegistry([makeBlockDef(1, "cube", surface as BlockSurfaceOptions)]),
        RangeError,
        name
      );
    }
  });
});
