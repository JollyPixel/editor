// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { TransparentScan } from "../../../src/view/postprocess/TransparentScan.ts";
import { splitBlendedAlpha } from "../../../src/view/shading/blendedPhase.ts";

function createMesh(
  material: THREE.Material | THREE.Material[]
): THREE.Mesh {
  return new THREE.Mesh(new THREE.BufferGeometry(), material);
}

describe("TransparentScan", () => {
  it("finds a visible transparent material anywhere in the tree", () => {
    const scene = new THREE.Scene();
    const group = new THREE.Group();
    group.add(createMesh(new THREE.MeshBasicMaterial({ transparent: true })));
    scene.add(createMesh(new THREE.MeshBasicMaterial()), group);

    assert.equal(new TransparentScan().scan(scene), "blended");
  });

  it("finds a transparent entry of a material array", () => {
    const scene = new THREE.Scene();
    scene.add(createMesh([
      new THREE.MeshBasicMaterial(),
      new THREE.MeshBasicMaterial({ transparent: true })
    ]));

    assert.equal(new TransparentScan().scan(scene), "blended");
  });

  it("ignores opaque materials and hidden subtrees", () => {
    const scene = new THREE.Scene();
    const hidden = new THREE.Group();
    hidden.visible = false;
    hidden.add(createMesh(new THREE.MeshBasicMaterial({ transparent: true })));
    scene.add(createMesh(new THREE.MeshBasicMaterial()), hidden);
    const scan = new TransparentScan();

    assert.equal(scan.scan(scene), "none");
    assert.equal(scan.scan(scene), "none");
  });

  it("reports a transparent split blended material past a plain one", () => {
    const split = new THREE.MeshBasicMaterial({ transparent: true });
    splitBlendedAlpha(split);
    const scene = new THREE.Scene();
    scene.add(
      createMesh(new THREE.MeshBasicMaterial({ transparent: true })),
      createMesh([new THREE.MeshBasicMaterial(), split])
    );

    assert.equal(new TransparentScan().scan(scene), "split");
  });

  it("ignores a split blended material drawn as opaque", () => {
    const split = new THREE.MeshBasicMaterial();
    splitBlendedAlpha(split);
    const scene = new THREE.Scene();
    scene.add(createMesh(split));

    assert.equal(new TransparentScan().scan(scene), "none");
  });
});
