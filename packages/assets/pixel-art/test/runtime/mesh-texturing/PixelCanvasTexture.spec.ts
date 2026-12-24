// Import Node.js Dependencies
import {
  beforeEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import type { Vec2 } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { PixelCanvasTexture } from "#src/runtime/mesh-texturing/PixelCanvasTexture.ts";
import { nextFrame } from "../../helpers/mock.ts";
import { FakeTextureSource } from "../../helpers/runtime/FakeTextureSource.ts";

// CONSTANTS
const kTexel = { x: 0, y: 0, width: 1, height: 1 };

function countDisposals(
  texture: THREE.Texture
): () => number {
  let disposals = 0;
  texture.addEventListener("dispose", () => {
    disposals++;
  });

  return () => disposals;
}

describe("PixelCanvasTexture", () => {
  let source: FakeTextureSource;
  let bridge: PixelCanvasTexture;

  beforeEach(() => {
    source = new FakeTextureSource();
    bridge = new PixelCanvasTexture(source, { flush: "manual" });
  });

  test("points a nearest-magnified, mipmapped sRGB texture at the source canvas by default", () => {
    assert.equal(bridge.texture.image, source.textureCanvas());
    assert.equal(bridge.texture.magFilter, THREE.NearestFilter);
    assert.equal(bridge.texture.minFilter, THREE.LinearMipmapLinearFilter);
    assert.equal(bridge.texture.generateMipmaps, true);
    assert.equal(bridge.texture.colorSpace, THREE.SRGBColorSpace);

    const { texture } = new PixelCanvasTexture(source, {
      filter: "linear",
      colorSpace: THREE.NoColorSpace
    });
    assert.equal(texture.magFilter, THREE.LinearFilter);
    assert.equal(texture.minFilter, THREE.LinearMipmapLinearFilter);
    assert.equal(texture.colorSpace, THREE.NoColorSpace);
  });

  test("a manual consume uploads the union of the changes since the last one, if any", () => {
    const { version } = bridge.texture;
    source.paint({ x: 10, y: 10, width: 2, height: 2 });
    source.paint({ x: 4, y: 20, width: 3, height: 1 });
    assert.equal(bridge.texture.version, version);

    assert.deepEqual(bridge.consume(), { x: 4, y: 10, width: 8, height: 11 });
    assert.equal(bridge.texture.version, version + 1);
    assert.equal(bridge.consume(), null);
    assert.equal(bridge.texture.version, version + 1);
  });

  test("an immediate flush uploads once per change", () => {
    const { texture } = new PixelCanvasTexture(source, { flush: "immediate" });
    const { version } = texture;
    source.paint(kTexel);
    source.paint(kTexel);

    assert.equal(texture.version, version + 2);
  });

  test("a frame flush coalesces a burst into one upload, then schedules again", () => {
    const queue: (() => void)[] = [];
    const framed = new PixelCanvasTexture(source, {
      flush: "frame",
      scheduler: (callback) => queue.push(callback)
    });
    const { version } = framed.texture;
    for (const uploads of [1, 2]) {
      source.paint(kTexel);
      source.paint(kTexel);
      assert.equal(queue.length, 1);
      assert.equal(framed.texture.version, version + uploads - 1);
      queue.pop()?.();
      assert.equal(framed.texture.version, version + uploads);
    }
    assert.equal(framed.consume(), null);

    source.paint(kTexel);
    framed.dispose();
    queue.pop()?.();
    assert.equal(framed.texture.version, version + 2);
  });

  test("uploads on the next animation frame by default", async() => {
    const { texture } = new PixelCanvasTexture(source);
    const { version } = texture;
    source.paint(kTexel);
    assert.equal(texture.version, version);
    await nextFrame();

    assert.equal(texture.version, version + 1);
  });

  test("a resize or a replacement points a new GPU texture at the canvas and dirties it whole", () => {
    const sizes: Vec2[] = [];
    bridge.on("resized", ({ size }) => sizes.push(size));
    const disposals = countDisposals(bridge.texture);
    const { image, version } = bridge.texture;

    source.emit("resized", { size: { x: 16, y: 8 } });
    assert.deepEqual(bridge.consume(), { x: 0, y: 0, width: 16, height: 8 });
    source.swapCanvas({ x: 32, y: 32 });
    assert.deepEqual(bridge.consume(), { x: 0, y: 0, width: 32, height: 32 });

    assert.notEqual(bridge.texture.image, image);
    assert.equal(bridge.texture.image, source.textureCanvas());
    assert.deepEqual(sizes, [{ x: 16, y: 8 }, { x: 32, y: 32 }]);
    assert.equal(disposals(), 2);
    assert.equal(bridge.texture.version, version + 4);
  });

  test("dispose releases the texture once and stops tracking the source", () => {
    const disposals = countDisposals(bridge.texture);
    source.paint(kTexel);
    bridge.dispose();
    bridge.dispose();
    source.paint(kTexel);
    source.swapCanvas({ x: 16, y: 16 });

    assert.equal(bridge.consume(), null);
    assert.equal(disposals(), 1);
  });

  describe("normalTexture", () => {
    test("is a linear, nearest texture over the generated map, created once", () => {
      source.toggleNormalMap();
      const texture = bridge.normalTexture();
      assert.ok(texture instanceof THREE.DataTexture);

      assert.equal(texture.colorSpace, THREE.NoColorSpace);
      assert.equal(texture.magFilter, THREE.NearestFilter);
      assert.equal(texture.minFilter, THREE.NearestFilter);
      assert.equal(texture.generateMipmaps, false);
      assert.equal(texture.flipY, true);
      assert.equal(texture.image.data, source.normals.pixels);
      assert.deepEqual([texture.image.width, texture.image.height], [64, 32]);
      assert.deepEqual([...source.normals.pixels.subarray(0, 4)], [128, 128, 255, 255]);
      assert.equal(source.normals.retained, true);
      assert.equal(bridge.normalTexture(), texture);
    });

    test("uploads a regenerated map and reallocates a resized one", async() => {
      source.toggleNormalMap();
      const texture = bridge.normalTexture();
      assert.ok(texture);
      const { version } = texture;
      source.normals.invalidateAll();
      await nextFrame();
      assert.equal(texture.version, version + 1);

      const disposals = countDisposals(texture);
      source.textureSize = { x: 16, y: 8 };
      source.pixels = new Uint8ClampedArray(16 * 8 * 4);
      source.normals.invalidateIslands();
      source.normals.flush();

      assert.equal(disposals(), 1);
      assert.equal(texture.image.data, source.normals.pixels);
      assert.deepEqual([texture.image.width, texture.image.height], [16, 8]);
    });

    test("is released and null once the feature is off, which toggles announce", () => {
      const events: boolean[] = [];
      bridge.on("normal-map-toggled", ({ enabled }) => events.push(enabled));
      assert.equal(bridge.normalTexture(), null);
      assert.equal(source.normals.retained, false);

      source.toggleNormalMap();
      const texture = bridge.normalTexture();
      assert.ok(texture && source.normalMap);
      const disposals = countDisposals(texture);
      source.toggleNormalMap(source.normalMap.withDefaults({ strength: 4 }));
      source.toggleNormalMap(null);

      assert.deepEqual(events, [true, false]);
      assert.equal(disposals(), 1);
      assert.equal(source.normals.retained, false);
      assert.equal(bridge.normalTexture(), null);
    });

    test("is released by dispose, which stops the toggles", () => {
      source.toggleNormalMap();
      const events: boolean[] = [];
      const enabled = new PixelCanvasTexture(source, { flush: "manual" });
      enabled.on("normal-map-toggled", (event) => events.push(event.enabled));
      assert.ok(enabled.normalTexture());
      source.toggleNormalMap();
      enabled.dispose();

      assert.equal(source.normals.retained, false);
      assert.equal(enabled.normalTexture(), null);
      source.toggleNormalMap(null);
      assert.deepEqual(events, []);
    });
  });
});
