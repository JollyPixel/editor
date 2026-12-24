// Import Node.js Dependencies
import {
  beforeEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  UVMap,
  UVRegion
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  UVGeometryBinding,
  type UVGeometryBindingOptions
} from "#src/runtime/mesh-texturing/UVGeometryBinding.ts";
import {
  BOX_FACE_RANGES,
  boxGeometry,
  NO_EDGE,
  readEdge,
  readRegion,
  readUv,
  readUvs
} from "../../helpers/runtime/geometry.ts";

// CONSTANTS
const kTextureSize = { x: 64, y: 64 };
const kRight = { x: 32, y: 0, width: 16, height: 16 };

function stackedRegion(
  id = "tracked",
  rect = { x: 0, y: 0, width: 16, height: 16 }
): UVRegion {
  return UVRegion.from({
    id,
    color: "#ff0000",
    state: "stacked",
    rect
  });
}

function bind(
  options: Partial<UVGeometryBindingOptions> = {}
) {
  const geometry = options.geometry ?? boxGeometry();
  const binding = new UVGeometryBinding({
    geometry,
    region: stackedRegion(),
    textureSize: kTextureSize,
    faceRanges: BOX_FACE_RANGES,
    ...options
  });

  return {
    binding,
    geometry
  };
}

describe("UVGeometryBinding", () => {
  test("projects a stacked region across every vertex on construction", () => {
    const { binding, geometry } = bind();

    assert.equal(binding.regionId, "tracked");
    assert.deepEqual(readUvs(geometry).slice(0, 6), [0, 1, 0.25, 1, 0, 0.75]);
    assert.deepEqual(readUv(geometry, 23), [0.25, 0.75]);
    assert.deepEqual(readRegion(geometry, 23), [0.5, 48.5, 15.5, 63.5]);
  });

  test("preserves the stride and offset of an interleaved UV attribute", () => {
    const buffer = new THREE.InterleavedBuffer(new Float32Array([
      10, 20, 0, 1,
      11, 21, 1, 1,
      12, 22, 0, 0,
      13, 23, 1, 0
    ]), 4);
    const { geometry } = bind({
      geometry: new THREE.BufferGeometry().setAttribute(
        "uv",
        new THREE.InterleavedBufferAttribute(buffer, 2, 2)
      ),
      faceRanges: { front: [{ start: 0, count: 4 }] }
    });

    assert.deepEqual(readUvs(geometry), [0, 1, 0.25, 1, 0, 0.75, 0.25, 0.75]);
    assert.deepEqual(Array.from(buffer.array.slice(0, 2)), [10, 20]);
  });

  test("applyFace rewrites the vertices of that face only, if the geometry has any", () => {
    const { binding, geometry } = bind();
    binding.applyFace("top", kRight);
    const partial = bind({ faceRanges: { front: BOX_FACE_RANGES.front } });
    partial.binding.applyFace("top", kRight);

    assert.deepEqual([4, 8, 9].map((index) => readUv(geometry, index)), [[0, 1], [0.5, 1], [0.75, 1]]);
    assert.deepEqual(readRegion(geometry, 8), [32.5, 48.5, 47.5, 63.5]);
    assert.deepEqual(readUv(partial.geometry, 8), [0, 1]);
  });

  test("applyFace without a face bounds the whole mesh by the rect of a triangle", () => {
    const { binding, geometry } = bind();
    binding.applyFace(null, {
      shape: "triangle",
      rect: { x: 16, y: 16, width: 16, height: 16 },
      corner: "top-left"
    });

    assert.deepEqual(readRegion(geometry, 0), [16.5, 32.5, 31.5, 47.5]);
    assert.deepEqual(readEdge(geometry, 0), NO_EDGE);
    assert.deepEqual(readUv(geometry, 0), [0.25, 0.75]);
  });

  test("resizeTexture and bindRegion project again", () => {
    const { binding, geometry } = bind();

    binding.resizeTexture({ x: 32, y: 32 });
    assert.deepEqual(readUvs(geometry).slice(2, 6), [0.5, 1, 0, 0.5]);
    assert.deepEqual(readRegion(geometry, 0), [0.5, 16.5, 15.5, 31.5]);

    binding.bindRegion(stackedRegion("other", { x: 0, y: 16, width: 16, height: 16 }));
    assert.equal(binding.regionId, "other");
    assert.deepEqual(readUv(geometry, 0), [0, 0.5]);
  });

  describe("follow", () => {
    let uv: UVMap;
    let binding: UVGeometryBinding;
    let geometry: THREE.BufferGeometry;

    beforeEach(() => {
      uv = new UVMap({ getCanvasSize: () => kTextureSize });
      ({ binding, geometry } = bind({
        region: uv.create({ id: "tracked", width: 16, height: 16 })
      }));
      binding.follow(uv);
    });

    test("previews a move and a resize, keeping the rotation, before they are committed", () => {
      uv.previewMove("tracked", kRight);
      assert.deepEqual(readUv(geometry, 1), [0.75, 1]);
      uv.previewResize("tracked", { x: 0, y: 0, width: 32, height: 16 });
      assert.deepEqual(readUv(geometry, 1), [0.5, 1]);

      uv.rotate("tracked", "cw");
      uv.previewMove("tracked", kRight);
      assert.deepEqual(readUvs(geometry).slice(0, 4), [0.75, 1, 0.75, 0.75]);
    });

    test("projects every commit like a new binding of the region", () => {
      const commits: [string, () => unknown][] = [
        ["moved", () => uv.move("tracked", { x: 0, y: 32, width: 16, height: 16 })],
        ["rotated", () => uv.rotate("tracked", "cw")],
        ["unfolded", () => uv.applyState("tracked", "unfolded")],
        ["net moved", () => uv.move("tracked", { x: 0, y: 0, width: 16, height: 16 })],
        ["freed", () => uv.applyState("tracked", "free")],
        ["face moved", () => uv.move("tracked", kRight, "top")]
      ];
      for (const [name, commit] of commits) {
        const before = readUvs(geometry);
        commit();
        const region = uv.get("tracked");
        assert.ok(region);
        assert.deepEqual(readUvs(geometry), readUvs(bind({ region }).geometry), name);
        if (name !== "freed") {
          assert.notDeepEqual(readUvs(geometry), before, name);
        }
      }
    });

    test("preview projects a drag from elsewhere, and other regions change nothing", () => {
      binding.preview(stackedRegion("tracked", kRight));
      const before = readUvs(geometry);
      assert.deepEqual(before.slice(2, 4), [0.75, 1]);

      binding.preview(stackedRegion("other"));
      uv.create({ id: "other", width: 16, height: 16 });
      uv.previewMove("other", { x: 48, y: 48, width: 16, height: 16 });
      uv.move("other", { x: 48, y: 48, width: 16, height: 16 });
      uv.rotate("other", "cw");

      assert.deepEqual(readUvs(geometry), before);
      assert.equal(binding.regionId, "tracked");
    });

    test("stops tracking once unfollowed or following another map", () => {
      const before = readUvs(geometry);

      binding.follow(new UVMap({ getCanvasSize: () => kTextureSize }));
      uv.previewMove("tracked", kRight);
      assert.deepEqual(readUvs(geometry), before);

      binding.follow(uv);
      binding.unfollow();
      binding.unfollow();
      uv.previewMove("tracked", kRight);
      uv.move("tracked", kRight);
      uv.rotate("tracked", "cw");
      uv.applyState("tracked", "unfolded");
      assert.deepEqual(readUvs(geometry), before);
    });
  });
});
