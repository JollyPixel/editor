// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  disposeObject3D,
  type DisposeObject3DOptions
} from "../../src/utils/disposeObject3D.ts";
import { isVisibleInHierarchy } from "../../src/utils/isVisibleInHierarchy.ts";
import { countDisposals } from "../helpers/countDisposals.ts";

class SelfDisposingMesh extends THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  override dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

function meshWith(
  material: THREE.Material | THREE.Material[]
): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(), material);
}

describe("disposeObject3D", () => {
  test("disposes each geometry and material once, whatever holds them", () => {
    for (const [name, build] of Object.entries({
      root: (geometry, material) => new THREE.Mesh(geometry, material),
      shared: (geometry, material) => new THREE.Group().add(
        new THREE.Mesh(geometry, material),
        new THREE.Mesh(geometry, [material, material])
      ),
      selfDisposing: (geometry, material) => new THREE.Group().add(
        new SelfDisposingMesh(geometry, material)
      ),
      instanced: (geometry, material) => new THREE.InstancedMesh(geometry, material, 4)
    } satisfies Record<
      string,
      (geometry: THREE.BufferGeometry, material: THREE.Material) => THREE.Object3D
    >)) {
      const geometry = new THREE.BoxGeometry();
      const material = new THREE.MeshBasicMaterial();
      const disposals = [countDisposals(geometry), countDisposals(material)];
      disposeObject3D(build(geometry, material));

      assert.deepEqual(disposals.map((count) => count()), [1, 1], name);
    }
  });

  test("disposes every material of a multi-material mesh", () => {
    const materials = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
    const disposals = materials.map(countDisposals);
    disposeObject3D(meshWith(materials));

    assert.deepEqual(disposals.map((count) => count()), [1, 1]);
  });

  test("disposes textures once, uniforms included, only when asked to", () => {
    for (const [options, expected] of [
      [{}, 0],
      [{ textures: true }, 1]
    ] as [DisposeObject3DOptions, number][]) {
      const texture = new THREE.Texture();
      const disposals = countDisposals(texture);
      disposeObject3D(new THREE.Group().add(
        meshWith(new THREE.MeshBasicMaterial({ map: texture })),
        meshWith(new THREE.MeshBasicMaterial({ map: texture }))
      ), options);
      assert.equal(disposals(), expected);

      const uniform = new THREE.Texture();
      const uniformDisposals = countDisposals(uniform);
      disposeObject3D(meshWith(new THREE.ShaderMaterial({
        uniforms: { uMap: { value: uniform }, uIntensity: { value: 1 } }
      })), options);
      assert.equal(uniformDisposals(), expected);
    }
  });

  test("closes an ImageBitmap source when disposing its texture", () => {
    let closed = 0;
    class FakeImageBitmap {
      close() {
        closed++;
      }
    }
    const previous = globalThis.ImageBitmap;
    globalThis.ImageBitmap = FakeImageBitmap as any;
    try {
      const map = new THREE.Texture(new FakeImageBitmap() as any);
      disposeObject3D(meshWith(new THREE.MeshBasicMaterial({ map })), { textures: true });
    }
    finally {
      globalThis.ImageBitmap = previous;
    }
    assert.equal(closed, 1);
  });

  test("disposes shared skeletons and nodes with their own dispose once", () => {
    const calls: string[] = [];
    const skeleton = Object.assign(new THREE.Skeleton([new THREE.Bone()]), {
      dispose: () => calls.push("skeleton")
    });
    const root = new THREE.Group().add(
      ...[0, 1].map(() => Object.assign(
        new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()),
        { skeleton }
      )),
      Object.assign(new THREE.Object3D(), { dispose: () => calls.push("node") })
    );
    disposeObject3D(root);

    assert.deepEqual(calls.toSorted(), ["node", "skeleton"]);
  });

  test("clears the root, and detaches it unless told not to", () => {
    for (const detach of [true, false]) {
      const parent = new THREE.Group();
      const root = new THREE.Group().add(new THREE.Mesh());
      parent.add(root);
      disposeObject3D(root, { detach });

      assert.deepEqual(parent.children, detach ? [] : [root]);
      assert.deepEqual(root.children, []);
    }
  });

  test("leaves out the subtrees stopAt picks, never the root", () => {
    const [own, inner] = [0, 1].map(() => meshWith(new THREE.MeshBasicMaterial()));
    const nested = new THREE.Group().add(inner);
    const root = new THREE.Group().add(own, nested);
    const disposals = [own, inner].map((mesh) => countDisposals(mesh.geometry));
    disposeObject3D(root, { stopAt: (object) => object === nested || object === root });

    assert.deepEqual(disposals.map((count) => count()), [1, 0]);
  });
});

describe("isVisibleInHierarchy", () => {
  test("is false as soon as the object or an ancestor is hidden", () => {
    const object = new THREE.Object3D();
    const parent = new THREE.Group().add(object);
    assert.equal(isVisibleInHierarchy(object), true);
    parent.visible = false;
    assert.equal(isVisibleInHierarchy(object), false);
  });
});
