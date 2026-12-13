// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  MaterialSurface,
  ModelDocument
} from "#src/model/index.ts";
import { ModelPrototype } from "#src/runtime/ModelPrototype.ts";

// CONSTANTS
const kTextureSize = { x: 64, y: 64 };

function meshes(
  root: THREE.Object3D
): THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] {
  const found: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      found.push(object);
    }
  });

  return found;
}

function createPrototype() {
  const document = new ModelDocument();
  const glass = document.addMaterial({
    name: "Glass",
    surface: MaterialSurface.create({ opacity: 0.5 })
  });
  assert.ok(glass !== null);
  document.addBlock({ name: "Body" });
  document.addBlock({ name: "Roof" });
  document.addBlock({ name: "Window", materialId: glass });
  const prototype = new ModelPrototype(document, {
    map: new THREE.Texture(),
    size: () => kTextureSize
  });

  return { prototype };
}

describe("ModelPrototype", () => {
  test("stops following the document once copied", () => {
    const document = new ModelDocument();
    document.addBlock({ name: "Body" });
    const prototype = new ModelPrototype(document, {
      map: new THREE.Texture(),
      size: () => kTextureSize
    });
    prototype.copy(false);

    document.addBlock({ name: "Roof" });

    assert.equal(meshes(prototype.copy(false).root).length, 1);
  });

  test("copies share the geometry and material of every block", () => {
    const { prototype } = createPrototype();

    const left = meshes(prototype.copy(false).root);
    const right = meshes(prototype.copy(false).root);

    assert.equal(left.length, 3);
    for (const [index, mesh] of left.entries()) {
      assert.notStrictEqual(mesh, right[index]);
      assert.strictEqual(mesh.geometry, right[index].geometry);
      assert.strictEqual(mesh.material, right[index].material);
    }
  });

  test("blocks with the same surface share one material", () => {
    const { prototype } = createPrototype();

    const materials = new Set(meshes(prototype.copy(false).root).map((mesh) => mesh.material));

    assert.equal(materials.size, 2);
  });

  test("a baked copy draws one merged mesh per material", () => {
    const { prototype } = createPrototype();
    const blocks = meshes(prototype.copy(false).root);
    const vertices = blocks.reduce((sum, mesh) => sum + mesh.geometry.getAttribute("position").count, 0);

    const baked = meshes(prototype.copy(true).root);

    assert.equal(baked.length, 2);
    assert.equal(
      baked.reduce((sum, mesh) => sum + mesh.geometry.getAttribute("position").count, 0),
      vertices
    );
    assert.strictEqual(baked[0].geometry, meshes(prototype.copy(true).root)[0].geometry);
  });

  test("keeps the shadow flags of each copy apart", () => {
    const { prototype } = createPrototype();
    const caster = prototype.copy(false);
    const other = prototype.copy(false);

    caster.castShadow = true;

    assert.ok(meshes(caster.root).every((mesh) => mesh.castShadow));
    assert.ok(meshes(other.root).every((mesh) => !mesh.castShadow));
  });
});
