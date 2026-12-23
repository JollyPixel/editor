// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PixelDocument } from "#src/PixelDocument.ts";
import { IslandMap } from "#src/normal/IslandMap.ts";
import { NormalMapConfig } from "#src/normal/NormalMapConfig.ts";
import { NormalMapGenerator } from "#src/normal/NormalMapGenerator.ts";
import type { SelectionRect } from "#src/types.ts";
import { RED } from "../helpers/colors.ts";
import { FakeFrames } from "../helpers/frames.ts";

function createNormals(
  t: TestContext
) {
  const frames = new FakeFrames(t);
  const doc = new PixelDocument({
    size: { x: 8, y: 8 },
    defaultColor: "#808080"
  });
  doc.enableNormalMap();
  const { normals } = doc;
  const changes: SelectionRect[] = [];
  normals.on("changed", (event) => changes.push(event.bounds));

  return {
    doc,
    frames,
    normals,
    changes,
    addTile(): void {
      doc.uv.restore({
        id: "tile",
        color: "#fff",
        state: "stacked",
        rect: { x: 0, y: 0, width: 4, height: 4 }
      });
    },
    committed(): NormalMapConfig {
      assert.ok(doc.normalMap);

      return doc.normalMap;
    },
    assertGenerated(
      config = doc.normalMap
    ): void {
      normals.flush();
      assert.deepEqual(normals.size, doc.size());
      assert.deepEqual(normals.pixels, NormalMapGenerator.generate({
        size: doc.size(),
        pixels: doc.buffer.pixels(),
        islands: IslandMap.fromRegions(doc.size(), doc.uv.regions),
        config
      }));
    }
  };
}

describe("NormalMap", () => {
  test("works only while a consumer retains it", (t) => {
    const { doc, frames, normals } = createNormals(t);
    doc.paintPixels([{ x: 1, y: 1 }], RED);
    normals.flush();
    assert.equal(frames.length, 0);
    assert.equal(normals.pixels.length, 0);
    assert.equal(doc.normals, normals);

    const releaseA = normals.retain();
    const releaseB = normals.retain();
    assert.equal(frames.length, 1);
    releaseA();
    releaseA();
    assert.equal(normals.retained, true);

    releaseB();
    assert.equal(frames.length, 0);
    doc.paintPixels([{ x: 2, y: 1 }], RED);
    assert.equal(normals.retained, false);
    assert.equal(frames.length, 0);
    assert.equal(normals.pixels.length, 0);
  });

  test("generates the whole map, then only the strokes of each frame in one pass", (t) => {
    const { doc, frames, normals, changes, assertGenerated } = createNormals(t);
    normals.retain();
    frames.run();
    assert.deepEqual(changes, [{ x: 0, y: 0, width: 8, height: 8 }]);
    assertGenerated();
    assert.equal(changes.length, 1);

    doc.paintPixels([{ x: 2, y: 2 }], RED);
    doc.paintPixels([{ x: 3, y: 2 }], RED);
    assert.equal(frames.length, 1);
    frames.run();

    assert.deepEqual(changes.slice(1), [{ x: 1, y: 1, width: 4, height: 3 }]);
    assertGenerated();
  });

  test("follows settings, zones, UV and size changes", (t) => {
    const { doc, normals, addTile, assertGenerated } = createNormals(t);
    const sizes: number[] = [];
    normals.on("resized", (event) => sizes.push(event.size.x));
    normals.retain();
    doc.paintPixels([{ x: 1, y: 1 }, { x: 5, y: 5 }], RED);
    assertGenerated();

    for (const change of [
      addTile,
      () => doc.assignNormalMapZone({ regionId: "tile", settings: { invert: true } }),
      () => doc.patchNormalMapDefaults({ strength: 6, border: "bevel" }),
      () => doc.disableNormalMap(),
      () => doc.resize({ x: 4, y: 2 })
    ]) {
      change();
      assertGenerated();
    }
    assert.equal(normals.islands.islands.length, 1);
    assert.deepEqual(sizes, [8, 4]);
  });

  describe("preview", () => {
    test("generates from its config without touching the document, until cleared", (t) => {
      const { doc, normals, committed, assertGenerated } = createNormals(t);
      doc.paintPixels([{ x: 1, y: 1 }], RED);
      normals.retain();
      doc.on("command", () => assert.fail("a preview is not a command"));
      const config = committed();
      const preview = config.withDefaults({ strength: 8 });

      normals.preview(preview);
      assertGenerated(preview);
      assert.equal(normals.config, preview);
      assert.equal(doc.normalMap, config);

      normals.preview(null);
      assertGenerated(config);
      assert.equal(normals.config, config);
    });

    test("is dropped on every island by a committed change", (t) => {
      const { doc, normals, addTile, committed, assertGenerated } = createNormals(t);
      doc.paintPixels([{ x: 1, y: 1 }, { x: 5, y: 5 }], RED);
      addTile();
      normals.retain();
      normals.preview(committed().withDefaults({ strength: 8 }));
      normals.flush();

      doc.assignNormalMapZone({ regionId: "tile", settings: { invert: true } });

      assertGenerated();
      assert.equal(normals.config, doc.normalMap);
    });

    test("is ignored while the feature is off", (t) => {
      const { doc, normals } = createNormals(t);
      doc.disableNormalMap();

      normals.preview(NormalMapConfig.create());

      assert.equal(normals.config, null);
    });
  });
});
