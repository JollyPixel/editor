// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as THREE from "three";
import { TextureDocument } from "@jolly-pixel/editor.host/scene";

// Import Internal Dependencies
import { ImageFileReference } from "#src/boot/ImageFileReference.ts";

interface Decoding {
  byte: number;
  disposed: boolean;
  finish(): void;
  fail(message: string): void;
}

function openReference() {
  const document = new TextureDocument();
  const ready = Promise.withResolvers<void>();
  const decodings: Decoding[] = [];
  const lease = { released: false };
  const reference = new ImageFileReference({
    document,
    ready: ready.promise,
    release: () => {
      lease.released = true;
    }
  }, {
    decode: (bytes) => {
      const { promise, resolve, reject } = Promise.withResolvers<THREE.Texture<HTMLImageElement>>();
      const image = { width: bytes[0] * 10, height: 10 } as HTMLImageElement;
      const texture = new THREE.Texture(image);
      const decoding: Decoding = {
        byte: bytes[0],
        disposed: false,
        finish: () => resolve(texture),
        fail: (message) => reject(new Error(message))
      };
      texture.addEventListener("dispose", () => {
        decoding.disposed = true;
      });
      decodings.push(decoding);

      return promise;
    }
  });

  return {
    document,
    ready,
    decodings,
    lease,
    reference,
    async load(
      byte: number
    ): Promise<void> {
      document.load(Uint8Array.of(byte));
      ready.resolve();
      await setImmediate();
    }
  };
}

describe("ImageFileReference", () => {
  test("shows the image once the asset is ready and decoded", async() => {
    const { decodings, reference, load } = openReference();
    await load(2);

    decodings[0].finish();
    await setImmediate();

    assert.equal(reference.picture?.aspect, 2);
    assert.equal(reference.problem, null);
  });

  test("takes a file replaced while the first one is still decoding", async() => {
    const { document, decodings, reference, load } = openReference();
    await load(1);
    document.load(Uint8Array.of(3));

    decodings[1].finish();
    decodings[0].finish();
    await setImmediate();

    assert.deepEqual(decodings.map(({ byte }) => byte), [1, 3]);
    assert.equal(reference.picture?.aspect, 3);
    assert.deepEqual(decodings.map(({ disposed }) => disposed), [true, false]);
  });

  test("keeps the last picture and says why a later file cannot be read", async() => {
    const { document, decodings, reference, load } = openReference();
    await load(2);
    decodings[0].finish();
    await setImmediate();
    let changes = 0;
    reference.subscribe("change", () => changes++);

    document.load(Uint8Array.of(3));
    decodings[1].fail("Unreadable");
    await setImmediate();

    assert.equal(reference.picture?.aspect, 2);
    assert.equal(reference.problem, "Unreadable");
    assert.equal(changes, 1);
  });

  test("reports an empty file and an asset that does not open", async() => {
    const empty = openReference();
    empty.ready.resolve();
    const refused = openReference();
    refused.ready.reject(new Error("Refused"));
    await setImmediate();

    assert.equal(empty.reference.problem, "The image is empty.");
    assert.equal(refused.reference.problem, "Refused");
  });

  test("disposes an image that finishes decoding after the release", async() => {
    const { decodings, lease, reference, load } = openReference();
    await load(2);

    reference.release();
    decodings[0].finish();
    await setImmediate();

    assert.equal(lease.released, true);
    assert.equal(decodings[0].disposed, true);
    assert.equal(reference.picture, null);
  });
});
