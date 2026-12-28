// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as THREE from "three";
import { TextureDocument } from "@jolly-pixel/asset.scene/contract";
import { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { ImageFileReference } from "#src/boot/ImageFileReference.ts";
import { PixelArtReference } from "#src/boot/PixelArtReference.ts";

function createLease<TDocument>(
  document: TDocument
) {
  const { promise: ready, resolve, reject } = Promise.withResolvers<void>();
  const lease = {
    document,
    ready,
    released: false,
    release() {
      lease.released = true;
    }
  };

  return {
    lease,
    async open(): Promise<void> {
      resolve();
      await setImmediate();
    },
    async refuse(): Promise<void> {
      reject(new Error("Refused"));
      await setImmediate();
    }
  };
}

function openImage() {
  const document = new TextureDocument();
  const harness = createLease(document);
  const decodings: PromiseWithResolvers<THREE.Texture<HTMLImageElement>>[] = [];
  const disposed: number[] = [];
  const reference = new ImageFileReference(harness.lease, {
    decode: () => {
      const decoding = Promise.withResolvers<THREE.Texture<HTMLImageElement>>();
      decodings.push(decoding);

      return decoding.promise;
    }
  });

  return {
    ...harness,
    reference,
    disposed,
    decodings,
    load: () => document.load(Uint8Array.of(1)),
    async finish(index: number, width: number): Promise<void> {
      const texture = new THREE.Texture({ width, height: 10 } as HTMLImageElement);
      texture.addEventListener("dispose", () => disposed.push(width));
      decodings[index].resolve(texture);
      await setImmediate();
    }
  };
}

describe("ImageFileReference", () => {
  test("shows the latest file, and keeps it with the reason a later one cannot be read", async() => {
    const { reference, disposed, decodings, load, open, finish } = openImage();
    let changes = 0;
    reference.subscribe("change", () => changes++);
    load();
    await open();
    load();
    await finish(1, 30);
    await finish(0, 10);
    assert.deepEqual([reference.picture?.aspect, reference.problem, changes], [3, null, 1]);
    assert.deepEqual(disposed, [10], "the replaced file decoded late");

    load();
    decodings[2].reject(new Error("Unreadable"));
    await setImmediate();
    assert.deepEqual([reference.picture?.aspect, reference.problem, changes], [3, "Unreadable", 2]);

    load();
    await finish(3, 20);
    assert.deepEqual([reference.picture?.aspect, reference.problem], [2, null]);
    assert.deepEqual(disposed, [10, 30]);
  });

  test("reports an empty file and an asset that does not open", async() => {
    const empty = openImage();
    const refused = openImage();
    await empty.open();
    await refused.refuse();

    assert.equal(empty.reference.problem, "The image is empty.");
    assert.equal(refused.reference.problem, "Refused");
  });

  test("disposes an image that finishes decoding after the release", async() => {
    const { lease, reference, disposed, load, open, finish } = openImage();
    load();
    await open();
    reference.release();
    await finish(0, 20);

    assert.deepEqual([lease.released, disposed, reference.picture], [true, [20], null]);
  });
});

describe("PixelArtReference", () => {
  function openPixels() {
    const harness = createLease(new PixelDocument({ size: { x: 32, y: 16 } }));

    return {
      ...harness,
      reference: new PixelArtReference(harness.lease)
    };
  }

  test("shows the pixels at their aspect and follows them, until released", async() => {
    const { lease, reference, open } = openPixels();
    let changes = 0;
    reference.subscribe("change", () => changes++);

    await open();
    assert.deepEqual([reference.picture?.aspect, changes], [2, 1]);
    lease.document.paintPixels([{ x: 1, y: 1 }], { r: 255, g: 0, b: 0, a: 255 });
    assert.equal(changes, 2);
    lease.document.resize({ x: 16, y: 16 });
    assert.equal(reference.picture?.aspect, 1);

    reference.release();
    assert.equal(lease.released, true);
  });

  test("draws nothing when released before the asset opens, or when it does not", async() => {
    const released = openPixels();
    const refused = openPixels();
    released.reference.release();
    await released.open();
    await refused.refuse();

    assert.deepEqual([released.reference.picture, released.reference.problem], [null, null]);
    assert.equal(refused.reference.problem, "Refused");
  });
});
