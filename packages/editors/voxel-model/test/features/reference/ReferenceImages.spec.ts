// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { REFERENCE_IMAGE_DEFAULTS } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { createReferenceFixture } from "../../fixtures/reference.ts";

describe("ReferenceImages", () => {
  test("opens nothing for a model without an image", async() => {
    const { assets, images } = createReferenceFixture();
    await setImmediate();

    assert.equal(images.image, null);
    assert.equal(images.picture, null);
    assert.deepEqual(assets.opened, []);
  });

  test("saves the chosen asset in the model, shown with the default placement", async() => {
    const { document, assets, images } = createReferenceFixture();

    await images.choose();
    await setImmediate();

    assert.deepEqual(document.tree.referenceImage, {
      ...REFERENCE_IMAGE_DEFAULTS,
      id: "sheet",
      kind: "texture"
    });
    assert.equal(images.picture, assets.opened[0].lease.picture);
  });

  test("releases the old asset and starts from the default placement when replaced", async() => {
    const { document, assets, images } = createReferenceFixture();
    await images.choose();
    images.change({ height: 9 });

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

  test("changes nothing when the picker is cancelled", async() => {
    const { document, assets, images } = createReferenceFixture();
    assets.next = null;

    await images.choose();

    assert.equal(document.tree.referenceImage, null);
  });

  test("releases the asset when hidden, removed, deleted or disposed", async() => {
    const closings: Array<(fixture: ReturnType<typeof createReferenceFixture>) => void> = [
      ({ images }) => images.change({ shown: false }),
      ({ images }) => images.remove(),
      ({ assets }) => assets.delete("sheet"),
      ({ images }) => images.dispose()
    ];
    for (const close of closings) {
      const fixture = createReferenceFixture();
      await fixture.images.choose();
      await setImmediate();

      close(fixture);

      assert.equal(fixture.assets.opened[0].lease.released, true, String(close));
      assert.equal(fixture.images.picture, null, String(close));
    }
  });

  test("keeps the link to a deleted asset and says it is gone", async() => {
    const { document, assets, images } = createReferenceFixture();
    await images.choose();

    assets.delete("sheet");

    assert.equal(images.problem, "The image no longer exists.");
    assert.equal(document.tree.referenceImage?.id, "sheet");
  });

  test("previews a placement without saving it until it is changed", async() => {
    const { document, images } = createReferenceFixture();
    await images.choose();

    images.preview({ opacity: 0.9 });
    assert.equal(images.image?.opacity, 0.9);
    assert.equal(document.tree.referenceImage?.opacity, REFERENCE_IMAGE_DEFAULTS.opacity);

    images.change({ opacity: 0.8 });
    assert.equal(images.image?.opacity, 0.8);
    assert.equal(document.tree.referenceImage?.opacity, 0.8);
  });

  test("follows a peer's change", async() => {
    const { document, images } = createReferenceFixture();
    await images.choose();
    const image = document.tree.referenceImage;
    assert.ok(image);

    document.applyRemote({
      action: "reference-image-changed",
      image: { ...image, x: 25 }
    }, "peer");

    assert.equal(images.image?.x, 25);
  });

  test("reports a failed import until the next attempt", async() => {
    const { document, assets, images } = createReferenceFixture();
    assets.failure = new Error("Too large");

    await images.importImage();
    assert.equal(images.problem, "Too large");
    assert.equal(document.tree.referenceImage, null);

    await images.choose();
    assert.equal(images.problem, null);
  });

  test("keeps reporting an image that does not open after a cancelled pick", async() => {
    const { assets, images } = createReferenceFixture();
    assets.openProblem = "Unreadable";
    await images.choose();
    assert.equal(images.problem, "Unreadable");

    assets.next = null;
    await images.choose();

    assert.equal(images.problem, "Unreadable");
    assert.equal(images.picture, null);
  });

  test("refuses every edit without the reference right", async() => {
    const { document, access, images } = createReferenceFixture();
    await images.choose();
    const saved = document.tree.referenceImage;
    access.grant("hierarchy");

    images.change({ height: 1 });
    images.preview({ height: 1 });
    images.remove();
    await images.choose();

    assert.equal(images.editable, false);
    assert.equal(images.importable, false);
    assert.equal(document.tree.referenceImage, saved);
    assert.deepEqual(images.image, saved);
  });
});
