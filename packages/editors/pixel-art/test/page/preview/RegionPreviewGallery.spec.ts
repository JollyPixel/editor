// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import type {
  UVMap,
  Vec2
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import type { RegionPreview } from "../../../page/src/preview/RegionPreviewBehavior.ts";
import { RegionPreviewGallery } from "../../../page/src/preview/RegionPreviewGallery.ts";
import { createViewCanvas } from "../../fixtures/canvas.ts";

// CONSTANTS
const kSize = {
  width: 16,
  height: 16
};

class FakePreview implements RegionPreview {
  readonly mesh = new THREE.Mesh();
  readonly rotation = new THREE.Euler();
  readonly followed: UVMap[] = [];
  readonly textureSizes: Vec2[] = [];
  readonly positions: THREE.Vector3[] = [];
  selected = false;
  disposed = 0;

  follow(
    uv: UVMap
  ): void {
    this.followed.push(uv);
  }

  resizeTexture(
    size: Vec2
  ): void {
    this.textureSizes.push(size);
  }

  moveTo(
    position: THREE.Vector3
  ): void {
    this.positions.push(position.clone());
  }

  markSelected(
    selected: boolean
  ): void {
    this.selected = selected;
  }

  rotateTo(
    rotation: THREE.Euler
  ): void {
    this.rotation.copy(rotation);
  }

  dispose(): void {
    this.disposed++;
  }
}

function open(
  uv = createViewCanvas().uv
) {
  const previews: FakePreview[] = [];
  const gallery = new RegionPreviewGallery({
    createPreview() {
      const preview = new FakePreview();
      previews.push(preview);

      return preview;
    },
    canvasManager: {
      uv,
      textureSize: { x: 32, y: 16 }
    }
  });

  return {
    uv,
    previews,
    gallery,
    selected: () => previews.map((preview) => preview.selected),
    disposed: () => previews.map((preview) => preview.disposed)
  };
}

describe("RegionPreviewGallery", () => {
  test("mirrors region lifecycle and selection until it is disposed", () => {
    const { uv, previews, gallery, selected, disposed } = open();

    uv.create({ id: "first", ...kSize });
    previews[0].rotation.y = 1;
    uv.create({ id: "second", ...kSize });
    assert.equal(previews[1].rotation.y, 1);
    assert.equal(gallery.meshes.length, 2);
    assert.deepEqual(previews.map((preview) => preview.followed), [[uv], [uv]]);

    uv.select("second");
    assert.deepEqual(selected(), [false, true]);
    gallery.refreshTextureSize();
    assert.deepEqual(previews[0].textureSizes, [{ x: 32, y: 16 }]);

    uv.delete("first");
    assert.deepEqual(disposed(), [1, 0]);
    assert.deepEqual(gallery.meshes, [previews[1].mesh]);
    assert.deepEqual(previews[1].positions.at(-1)?.toArray(), [0, 0, 0]);

    gallery.dispose();
    gallery.dispose();
    uv.create({ id: "after-dispose", ...kSize });
    assert.deepEqual(disposed(), [1, 1]);
    assert.deepEqual(gallery.meshes, []);
  });

  test("previews regions that exist before construction", () => {
    const { uv } = createViewCanvas();
    uv.create({ id: "first", ...kSize });
    uv.create({ id: "second", ...kSize });
    uv.select("second");
    const { gallery, selected } = open(uv);

    assert.equal(gallery.meshes.length, 2);
    assert.deepEqual(selected(), [false, true]);
  });
});
