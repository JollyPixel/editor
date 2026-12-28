// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { PIXEL_ART_KIND } from "@jolly-pixel/asset.pixel-art/client";
import { ModelDocument } from "@jolly-pixel/asset.voxel-model/client";
import type { BlockMesh } from "@jolly-pixel/asset.voxel-model/runtime";
import type {
  AssetOpener,
  AssetDocumentKind
} from "@jolly-pixel/asset-server/client";
import { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  MODEL_TEXTURE_DOCUMENT_KIND,
  VOXEL_MODEL_DOCUMENT_KIND,
  VoxelModelViewer
} from "#src/viewer/VoxelModelViewer.ts";

function setup(
  linked = true
) {
  const model = new ModelDocument();
  const pixels = new PixelDocument({ size: { x: 64, y: 64 } });
  const documents = new Map<AssetDocumentKind<any>, unknown>([
    [VOXEL_MODEL_DOCUMENT_KIND, model],
    [MODEL_TEXTURE_DOCUMENT_KIND, pixels]
  ]);
  const calls: string[] = [];
  const loads = new Map<string, () => void>();
  const assets = {
    open: (kind: AssetDocumentKind<any>, assetId: string) => {
      const { promise, resolve } = Promise.withResolvers<void>();
      calls.push(`open ${assetId}`);
      loads.set(assetId, resolve);

      return {
        document: documents.get(kind),
        ready: promise,
        release: () => calls.push(`release ${assetId}`)
      };
    }
  };

  return {
    model,
    pixels,
    calls,
    loads,
    open: () => new VoxelModelViewer({
      assets: assets as unknown as AssetOpener,
      dependencies: {
        listDependencies: (assetId) => (
          linked && assetId === "model-1" ? [{ id: "texture-1", kind: PIXEL_ART_KIND }] : []
        )
      },
      modelId: "model-1"
    }),
    paint: (x: number) => pixels.paintPixels([{ x, y: 1 }], { r: 255, g: 0, b: 0, a: 255 })
  };
}

describe("VoxelModelViewer", () => {
  test("leases the model with the texture it links, and is ready once both are loaded", async() => {
    const { model, calls, loads, open } = setup();
    const viewer = open();
    let ready = false;
    viewer.ready.then(() => {
      ready = true;
    });

    assert.equal(viewer.document, model);
    loads.get("model-1")?.();
    await setImmediate();
    assert.equal(ready, false);
    loads.get("texture-1")?.();
    await setImmediate();
    assert.equal(ready, true);

    viewer.release();
    assert.deepEqual(calls, ["open model-1", "open texture-1", "release texture-1", "release model-1"]);
  });

  test("refuses a model that links no texture, before leasing anything", () => {
    const { calls, open } = setup(false);

    assert.throws(open, /has no pixel-art texture/);
    assert.deepEqual(calls, []);
  });

  test("shares a merged surface across copies and replaces it on a live edit", () => {
    const { model, open, paint } = setup();
    const viewer = open();
    model.addBlock({ name: "Body" });
    const copies = Array.from({ length: 3 }, () => viewer.createView({
      baked: true,
      requestFrame: () => undefined
    }));
    function meshes(): BlockMesh[] {
      return copies.flatMap((copy) => copy.root.children[0].children as BlockMesh[]);
    }
    const [first] = meshes();
    let disposed = 0;
    first.geometry.addEventListener("dispose", () => disposed++);
    copies[0].castShadow = true;
    copies[1].receiveShadow = true;

    paint(1);
    assert.ok(meshes()[0] === first);
    model.addBlock({ name: "Roof" });

    const updated = meshes();
    assert.equal(disposed, 1);
    assert.equal(updated.length, 3);
    assert.equal(new Set(updated.map((mesh) => mesh.material)).size, 1);
    assert.equal(new Set(updated.map((mesh) => mesh.geometry)).size, 1);
    assert.ok(updated[0].geometry !== first.geometry);
    assert.deepEqual(updated.map((mesh) => mesh.castShadow), [true, false, false]);
    assert.deepEqual(updated.map((mesh) => mesh.receiveShadow), [false, true, false]);
  });

  test("asks its live views for a frame and remaps them as the texture changes", () => {
    const { model, pixels, open, paint } = setup();
    const viewer = open();
    const calls: string[] = [];
    model.addBlock({ name: "Body" });
    const [view, disposedView] = ["view", "disposed view"].map((name) => viewer.createView(
      { baked: false, requestFrame: () => calls.push(name) },
      (detach) => () => {
        detach();
        calls.push(`${name} detached`);
      }
    ));
    function mesh(): BlockMesh {
      return view.root.children[0].children[0].children[0] as BlockMesh;
    }

    assert.ok(mesh().material.map === viewer.texture.map);
    disposedView.dispose();
    paint(1);
    assert.deepEqual(calls.splice(0), ["disposed view detached", "view"]);

    const before = mesh().geometry.getAttribute("uv").getX(0);
    pixels.resize({ x: 128, y: 128 });
    assert.ok(before > 0);
    assert.equal(mesh().geometry.getAttribute("uv").getX(0), before / 2);

    viewer.release();
    calls.length = 0;
    paint(2);
    assert.deepEqual(calls, []);
  });
});
