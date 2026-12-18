// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { ReferenceBackdrop } from "#src/features/reference/ReferenceBackdrop.ts";
import { createReferenceFixture } from "../../fixtures/reference.ts";

async function createBackdrop() {
  const fixture = createReferenceFixture();
  const scene = new THREE.Scene();
  const frames = { requested: 0 };
  const backdrop = new ReferenceBackdrop({
    scene,
    images: fixture.images,
    requestFrame: () => frames.requested++
  });

  return { ...fixture, scene, frames, backdrop };
}

describe("ReferenceBackdrop", () => {
  test("stays hidden and asks for no frame until an image is open", async() => {
    const { images, frames, backdrop } = await createBackdrop();
    assert.equal(backdrop.mesh.visible, false);
    assert.equal(frames.requested, 0);

    await images.choose();
    await setImmediate();

    assert.equal(backdrop.mesh.visible, true);
    assert.ok(frames.requested > 0);
  });

  test("fills the viewport's height at the image's aspect, then follows its size and offset", async() => {
    const { images, backdrop } = await createBackdrop();
    await images.choose();
    await setImmediate();
    const { mesh } = backdrop;
    assert.deepEqual(mesh.scale.toArray(), [2, 1, 1]);
    assert.deepEqual(mesh.position.toArray(), [0, 0, 0]);

    images.change({ height: 50, x: 25, y: -10 });

    assert.deepEqual(mesh.scale.toArray(), [1, 0.5, 1]);
    assert.deepEqual(mesh.position.toArray(), [0.25, -0.1, 0]);
  });

  test("draws before the blocks without hiding them, at the image's opacity", async() => {
    const { images, backdrop } = await createBackdrop();
    await images.choose();
    await setImmediate();
    images.change({ opacity: 0.25 });
    const { mesh } = backdrop;

    assert.ok(mesh.renderOrder < 0);
    assert.equal(mesh.frustumCulled, false);
    assert.equal(mesh.material.transparent, false);
    assert.equal(mesh.material.depthTest, false);
    assert.equal(mesh.material.depthWrite, false);
    assert.equal(mesh.material.opacity, 0.25);
  });

  test("follows the source when it changes size", async() => {
    const { assets, images, backdrop } = await createBackdrop();
    await images.choose();
    await setImmediate();
    const { lease } = assets.opened[0];
    assert.ok(lease.picture);

    lease.picture.aspect = 1;
    lease.emit("change");

    assert.equal(backdrop.mesh.scale.x, backdrop.mesh.scale.y);
  });

  test("hides with the image and leaves the scene on dispose", async() => {
    const { scene, images, backdrop } = await createBackdrop();
    await images.choose();
    await setImmediate();

    images.change({ shown: false });
    assert.equal(backdrop.mesh.visible, false);

    backdrop.dispose();
    assert.equal(scene.children.length, 0);
  });
});
