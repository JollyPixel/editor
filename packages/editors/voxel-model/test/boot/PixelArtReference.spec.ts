// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { PixelArtReference } from "#src/boot/PixelArtReference.ts";

function openReference() {
  const ready = Promise.withResolvers<void>();
  const lease = { released: false };
  const reference = new PixelArtReference({
    document: new PixelDocument({ size: { x: 32, y: 16 } }),
    ready: ready.promise,
    release: () => {
      lease.released = true;
    }
  });

  return { ready, lease, reference };
}

describe("PixelArtReference", () => {
  test("shows the pixels at their aspect once the asset is ready", async() => {
    const { ready, reference } = openReference();
    let changes = 0;
    reference.subscribe("change", () => changes++);

    ready.resolve();
    await setImmediate();

    assert.equal(reference.picture?.aspect, 2);
    assert.equal(changes, 1);
    reference.release();
  });

  test("draws nothing when released before the asset is ready", async() => {
    const { ready, lease, reference } = openReference();

    reference.release();
    ready.resolve();
    await setImmediate();

    assert.equal(lease.released, true);
    assert.equal(reference.picture, null);
    assert.equal(reference.problem, null);
  });

  test("reports an asset that does not open", async() => {
    const { ready, reference } = openReference();

    ready.reject(new Error("Refused"));
    await setImmediate();

    assert.equal(reference.problem, "Refused");
  });
});
