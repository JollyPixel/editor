// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { ModelPreview } from "#src/preview/ModelPreview.ts";
import { cubeModelGlb } from "#src/seed/cubeModel.ts";
import { modelFile } from "../helpers/modelFiles.ts";

// CONSTANTS
const kBroken = new TextEncoder().encode("not a model");
const kTexturedObj = new TextEncoder().encode(
  "v 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 0 1\nf 1/1 2/2 3/3\n"
);

function externalBufferCube() {
  const glb = cubeModelGlb();
  const jsonEnd = 20 + new DataView(glb.buffer).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(glb.slice(20, jsonEnd)));
  json.buffers[0].uri = "cube.bin";

  return {
    gltf: new TextEncoder().encode(JSON.stringify(json)),
    buffer: glb.slice(jsonEnd + 8)
  };
}

function modelPreview(
  path: string,
  bytes: Uint8Array | null
) {
  const { file, catalog, document } = modelFile(path, bytes);

  return {
    catalog,
    document,
    preview: new ModelPreview(file, catalog)
  };
}

function assertCube(
  preview: ModelPreview
): void {
  const { view } = preview;
  assert.equal(view.status, "ready");
  assert.deepEqual(
    view.model.animations.map((clip) => [clip.name, clip.duration]),
    [["spin", 2], ["bounce", 1]]
  );
  assert.deepEqual({ ...view.stats }, {
    meshes: 1,
    vertices: 24,
    triangles: 12,
    materials: 1,
    bones: 0,
    clips: 2
  });
  const bounds = new THREE.Box3().setFromObject(view.model.object, true);
  assert.deepEqual(
    [bounds.min.toArray(), bounds.max.toArray()],
    [[-0.5, 0, -0.5], [0.5, 1, 0.5]]
  );
}

function textureMap(
  preview: ModelPreview
): THREE.Texture | null {
  const mesh = preview.model?.object.getObjectByProperty("type", "Mesh");
  assert.ok(mesh instanceof THREE.Mesh);
  assert.ok(mesh.material instanceof THREE.MeshPhongMaterial);

  return mesh.material.map;
}

describe("ModelPreview", () => {
  test("reads the seeded cube with its two clips until unfollowed", async() => {
    const { document, preview } = modelPreview("models/cube.glb", cubeModelGlb());

    const unfollow = preview.follow();
    await preview.settled();
    assertCube(preview);

    unfollow();
    document.load(cubeModelGlb());
    assert.equal(preview.view.status, "empty");
  });

  test("reports a file it cannot read", async() => {
    const { preview } = modelPreview("broken.glb", kBroken);

    preview.follow();
    await assert.rejects(preview.settled());
    assert.equal(preview.view.status, "failed");
    assert.equal(preview.model, null);
  });

  test("names the external buffer a .gltf file needs and reloads once it is added", async() => {
    const { gltf, buffer } = externalBufferCube();
    const { catalog, preview } = modelPreview("models/cube.gltf", gltf);

    preview.follow();
    await assert.rejects(preview.settled(), /"cube\.bin"/);
    assert.ok("missing" in preview.view);
    assert.deepEqual(preview.view.missing, ["cube.bin"]);

    catalog.add("models/cube.bin", buffer);
    await preview.settled();
    assertCube(preview);
  });

  test("paints an .obj model once its image lands beside it", async() => {
    const { catalog, preview } = modelPreview("models/sphere.obj", kTexturedObj);
    preview.follow();
    await preview.settled();
    assert.equal(textureMap(preview), null);

    catalog.add("models/sphere.png", new Uint8Array([7]));
    await preview.settled();
    assert.ok(textureMap(preview) instanceof THREE.Texture);
  });

  test("keeps only the latest file when the source changes mid-load", async() => {
    const { document, preview } = modelPreview("cube.glb", kBroken);
    const statuses: string[] = [];
    preview.subscribe("change", () => statuses.push(preview.view.status));

    preview.follow();
    document.load(cubeModelGlb());
    await preview.settled();
    assert.deepEqual(statuses, ["loading", "loading", "ready"]);
  });

  test("shows nothing for an empty file", async() => {
    const { preview } = modelPreview("cube.glb", null);

    preview.follow();
    await preview.settled();
    assert.deepEqual([preview.view.status, preview.model], ["empty", null]);
  });
});
