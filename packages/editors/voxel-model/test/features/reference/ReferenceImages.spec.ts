// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { REFERENCE_IMAGE_DEFAULTS } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { ReferenceBackdrop } from "#src/features/reference/ReferenceBackdrop.ts";
import { createReferenceFixture } from "../../fixtures/reference.ts";

async function openFixture() {
  const fixture = createReferenceFixture();
  await fixture.images.choose();

  return fixture;
}

describe("ReferenceImages", () => {
  test("saves the chosen asset with the default placement and releases the one it replaces", async() => {
    const { document, assets, images } = createReferenceFixture();
    assert.deepEqual([images.image, images.picture, assets.opened], [null, null, []]);

    await images.choose();
    assert.deepEqual(document.tree.referenceImage, {
      ...REFERENCE_IMAGE_DEFAULTS,
      id: "sheet",
      kind: "texture"
    });
    assert.equal(images.picture, assets.opened[0].lease.picture);

    images.change({ height: 9 });
    assets.next = null;
    await images.choose();
    assert.equal(document.tree.referenceImage?.height, 9, "picker cancelled");

    assets.next = { id: "photo", kind: "texture" };
    await images.importImage();
    assert.deepEqual(document.tree.referenceImage, {
      ...REFERENCE_IMAGE_DEFAULTS,
      id: "photo",
      kind: "texture"
    });
    assert.deepEqual(
      assets.opened.map(({ id, lease }) => [id, lease.released]),
      [["sheet", true], ["photo", false]]
    );
  });

  test("releases the asset when hidden, removed, deleted or disposed", async() => {
    const closings: Array<(fixture: ReturnType<typeof createReferenceFixture>) => void> = [
      ({ images }) => images.change({ shown: false }),
      ({ images }) => images.remove(),
      ({ assets }) => assets.delete("sheet"),
      ({ images }) => images.dispose()
    ];

    for (const close of closings) {
      const fixture = await openFixture();
      close(fixture);

      assert.equal(fixture.assets.opened[0].lease.released, true, String(close));
      assert.equal(fixture.images.picture, null, String(close));
    }
  });

  test("previews a placement without saving it until it, or a peer's one, is stored", async() => {
    const { document, images } = await openFixture();

    images.preview({ opacity: 0.9 });
    assert.equal(images.image?.opacity, 0.9);
    assert.equal(document.tree.referenceImage?.opacity, REFERENCE_IMAGE_DEFAULTS.opacity);
    images.change({ opacity: 0.8 });
    assert.equal(images.image?.opacity, 0.8);

    const { referenceImage: image } = document.tree;
    assert.equal(image?.opacity, 0.8);
    document.applyRemote({
      action: "reference-image-changed",
      image: { ...image, x: 25 }
    }, "peer");
    assert.equal(images.image?.x, 25);
  });

  test("reports what failed until the next attempt, and an asset that does not open or is gone", async() => {
    const { document, assets, images } = createReferenceFixture();
    assets.failure = new Error("Too large");
    await images.importImage();
    assert.deepEqual([images.problem, document.tree.referenceImage], ["Too large", null]);

    assets.openProblem = "Unreadable";
    await images.choose();
    assert.equal(images.problem, "Unreadable");
    assets.next = null;
    await images.choose();
    assert.deepEqual([images.problem, images.picture], ["Unreadable", null], "picker cancelled");

    assets.delete("sheet");
    assert.equal(images.problem, "The image no longer exists.");
    assert.equal(document.tree.referenceImage?.id, "sheet");
  });

  test("refuses every edit without the reference right", async() => {
    const { document, access, images } = await openFixture();
    const saved = document.tree.referenceImage;
    access.grant("hierarchy");

    images.change({ height: 1 });
    images.preview({ height: 1 });
    images.remove();
    await images.choose();

    assert.deepEqual([images.editable, images.importable], [false, false]);
    assert.equal(document.tree.referenceImage, saved);
    assert.deepEqual(images.image, saved);
  });
});

describe("ReferenceBackdrop", () => {
  test("fills the viewport's height at the image's aspect, following its placement and source", async() => {
    const { assets, images } = createReferenceFixture();
    const scene = new THREE.Scene();
    let frames = 0;
    const backdrop = new ReferenceBackdrop({
      scene,
      images,
      requestFrame: () => frames++
    });
    const { mesh } = backdrop;
    assert.deepEqual([mesh.visible, frames], [false, 0]);

    await images.choose();
    assert.equal(mesh.visible, true);
    assert.ok(frames > 0);
    assert.deepEqual([mesh.scale.toArray(), mesh.position.toArray()], [[2, 1, 1], [0, 0, 0]]);
    images.change({ height: 50, x: 25, y: -10 });
    assert.deepEqual([mesh.scale.toArray(), mesh.position.toArray()], [[1, 0.5, 1], [0.25, -0.1, 0]]);

    const { lease } = assets.opened[0];
    assert.ok(lease.picture);
    assert.ok(mesh.material.map === lease.picture.map);
    lease.picture.aspect = 1;
    lease.emit("change");
    assert.equal(mesh.scale.x, 0.5);

    frames = 0;
    images.change({ shown: false });
    assert.equal(mesh.visible, false);
    assert.ok(frames > 0);
    let disposed = 0;
    mesh.geometry.addEventListener("dispose", () => disposed++);
    backdrop.dispose();
    assert.deepEqual([scene.children.length, disposed], [0, 1]);
  });

  test("draws before the blocks without hiding them, at the image's opacity", async() => {
    const { images } = await openFixture();
    const { mesh } = new ReferenceBackdrop({
      scene: new THREE.Scene(),
      images,
      requestFrame: () => undefined
    });

    images.change({ opacity: 0.25 });

    assert.ok(mesh.renderOrder < 0);
    assert.equal(mesh.frustumCulled, false);
    const { transparent, depthTest, depthWrite, opacity } = mesh.material;
    assert.deepEqual([transparent, depthTest, depthWrite, opacity], [false, false, false, 0.25]);
  });
});
