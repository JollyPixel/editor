// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { HighlightBoxSilhouette } from "#src/index.ts";
import {
  createDefaultHighlightOverlayRegistry
} from "#src/mesh-highlight/overlays/builtinHighlightOverlayFactories.ts";
import { watchDisposal } from "../../fixtures/disposal.ts";
import { createBoxMesh } from "../helpers.ts";
import {
  findBackPass,
  colorAt,
  readLastColor
} from "./helpers.ts";

describe("constructor", () => {
  test("defaults to opaque white, 0.05 units thick past the inner border, depth-tested", () => {
    const overlay = new HighlightBoxSilhouette({ target: createBoxMesh() });
    overlay.geometry.computeBoundingBox();
    const box = overlay.geometry.boundingBox as THREE.Box3;

    assert.strictEqual(`#${overlay.color.getHexString()}`, "#ffffff");
    assert.strictEqual(overlay.material.opacity, 1);
    assert.ok(Math.abs((box.max.x - box.min.x) - 1.14) < 1e-6);
    assert.strictEqual(overlay.material.depthTest, true);
    assert.strictEqual(overlay.material.depthWrite, true);
    assert.strictEqual(overlay.renderOrder, 1);
  });

  test("colors the inner border and the outer ring differently", () => {
    const overlay = new HighlightBoxSilhouette({
      target: createBoxMesh(), color: "#ff0000", innerColor: "#00ff00"
    });

    const first = colorAt(overlay.geometry, 0);
    const last = readLastColor(overlay.geometry);
    assert.strictEqual(`#${first.getHexString()}`, "#00ff00");
    assert.strictEqual(`#${last.getHexString()}`, "#ff0000");
  });

  test("skips the inner color entirely when innerThickness is 0", () => {
    const overlay = new HighlightBoxSilhouette({
      target: createBoxMesh(), color: "#ff0000", innerColor: "#00ff00", innerThickness: 0
    });

    const count = overlay.geometry.getAttribute("position").count;
    for (let index = 0; index < count; index++) {
      assert.strictEqual(`#${colorAt(overlay.geometry, index).getHexString()}`, "#ff0000");
    }
  });

  test("xray drops depth write and adds a single pass for the occluded portion", () => {
    const overlay = new HighlightBoxSilhouette({ target: createBoxMesh(), xray: true, opacity: 0.8 });

    assert.strictEqual(overlay.material.depthTest, true);
    assert.strictEqual(overlay.material.depthWrite, false);
    assert.strictEqual(overlay.renderOrder, 999);
    assert.strictEqual(overlay.children.length, 1);
    const back = findBackPass(overlay);
    assert.ok(back);
    assert.strictEqual(back.material.depthTest, true);
    assert.strictEqual(back.material.opacity, 0.8);
  });

  test("skips transparent passes unless they write depth", () => {
    const overlay = new HighlightBoxSilhouette({
      target: createBoxMesh(),
      xray: true,
      opacity: 0
    });

    assert.equal(overlay.material.visible, false);
    assert.equal(overlay.children.length, 0);

    overlay.occludedOpacity = 0.25;
    assert.equal(findBackPass(overlay)?.material.visible, true);
    assert.equal(findBackPass(overlay)?.material.opacity, 0.25);

    overlay.occludedOpacity = 0;
    assert.equal(overlay.children.length, 0);

    overlay.xray = false;
    assert.equal(overlay.material.visible, true);

    overlay.xray = true;
    overlay.opacity = 0.5;
    assert.equal(overlay.material.visible, true);

    overlay.dispose();
  });

  test("dims the occluded portion further when occludedOpacity is set", () => {
    const overlay = new HighlightBoxSilhouette({
      target: createBoxMesh(), xray: true, opacity: 0.8, occludedOpacity: 0.2
    });

    assert.strictEqual(findBackPass(overlay)?.material.opacity, 0.2);
  });

  test("renders a peer indicator below a local one, with or without xray", () => {
    for (const xray of [true, false]) {
      const local = new HighlightBoxSilhouette({ target: createBoxMesh(), xray });
      const peer = new HighlightBoxSilhouette({ target: createBoxMesh(), xray, peer: true });

      assert.ok(peer.renderOrder < local.renderOrder, `xray ${xray}`);
    }
  });

  test("honors an explicit render order over the xray default", () => {
    const overlay = new HighlightBoxSilhouette({ target: createBoxMesh(), xray: true, renderOrder: 500 });

    assert.strictEqual(overlay.renderOrder, 500);
  });
});

describe("color", () => {
  test("uploads new outer ring colors, leaving the inner border untouched", () => {
    const overlay = new HighlightBoxSilhouette({
      target: createBoxMesh(), color: "#000000", innerColor: "#00ff00"
    });
    const attribute = overlay.geometry.getAttribute("color") as THREE.BufferAttribute;
    const version = attribute.version;

    overlay.color = "#0000ff";

    const first = colorAt(overlay.geometry, 0);
    const last = readLastColor(overlay.geometry);
    assert.strictEqual(`#${first.getHexString()}`, "#00ff00");
    assert.strictEqual(`#${last.getHexString()}`, "#0000ff");
    assert.ok(attribute.version > version);
  });
});

describe("opacity", () => {
  test("updates the shared material opacity without ever leaving the transparent pass", () => {
    const overlay = new HighlightBoxSilhouette({ target: createBoxMesh() });

    overlay.opacity = 0.5;
    assert.strictEqual(overlay.material.opacity, 0.5);
    assert.strictEqual(overlay.material.transparent, true);

    overlay.opacity = 1;
    assert.strictEqual(overlay.material.opacity, 1);
    assert.strictEqual(overlay.material.transparent, true);
  });
});

describe("xray", () => {
  test("toggles depth write and the occluded pass, keeping depth test and render order", () => {
    const overlay = new HighlightBoxSilhouette({ target: createBoxMesh() });
    const before = overlay.renderOrder;

    overlay.xray = true;
    assert.strictEqual(overlay.material.depthTest, true);
    assert.strictEqual(overlay.material.depthWrite, false);
    assert.strictEqual(overlay.renderOrder, before);
    assert.strictEqual(overlay.children.length, 1);

    overlay.xray = false;
    assert.strictEqual(overlay.material.depthWrite, true);
    assert.strictEqual(overlay.children.length, 0);
  });

  test("xrayDepthWrite keeps depth write on under xray, even after toggling", () => {
    const overlay = new HighlightBoxSilhouette({ target: createBoxMesh(), xray: true, xrayDepthWrite: true });

    assert.strictEqual(overlay.material.depthWrite, true);
    assert.strictEqual(findBackPass(overlay)?.material.depthWrite, false);

    overlay.xray = false;
    overlay.xray = true;

    assert.strictEqual(overlay.material.depthWrite, true);
  });
});

describe("dispose", () => {
  test("removes itself from the target and disposes its own and the occluded pass's resources", () => {
    const target = createBoxMesh();
    const overlay = new HighlightBoxSilhouette({ target, xray: true });
    const counts = watchDisposal(
      overlay.geometry,
      overlay.material,
      findBackPass(overlay)?.material
    );

    overlay.dispose();

    assert.strictEqual(target.children.length, 0);
    assert.deepStrictEqual(counts, [1, 1, 1]);
  });
});

describe("boxSilhouette factory", () => {
  test("draws a peer indicator one step below the requested render order", () => {
    const registry = createDefaultHighlightOverlayRegistry();
    const [local, peer] = [false, true].map((isPeer) => registry.create(createBoxMesh(), {
      technique: "boxSilhouette",
      color: "#ffffff",
      opacity: 1,
      xray: true,
      peer: isPeer,
      renderOrder: 42
    }) as HighlightBoxSilhouette);

    assert.strictEqual(local.renderOrder, 42);
    assert.strictEqual(peer.renderOrder, 41);
  });
});
