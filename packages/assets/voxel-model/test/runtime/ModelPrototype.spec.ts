// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  BlockTransform,
  BlockNet,
  MaterialSurface,
  ModelDocument,
  type BlockNodeJSON
} from "#src/model/index.ts";
import { ModelPrototype } from "#src/runtime/ModelPrototype.ts";
import type { BlockMesh } from "#src/runtime/blocks/BlockBody.ts";

// CONSTANTS
const kTextureSize = { x: 64, y: 64 };
const kTexture = {
  map: new THREE.Texture(),
  size: () => kTextureSize
};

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
  const prototype = new ModelPrototype(document.tree, kTexture);

  return { prototype };
}

function blockAt(
  id: string,
  parentId: string | null,
  x: number
): BlockNodeJSON {
  return {
    kind: "block",
    id,
    parentId,
    name: id,
    transform: BlockTransform.create({ position: { x, y: 0, z: 0 } }),
    flipAxes: { x: false, y: false, z: false },
    shape: { type: "box" },
    uv: BlockNet.create()
  };
}

function onlyMeshes(
  document: ModelDocument
): BlockMesh[] {
  return meshes(new ModelPrototype(document.tree, kTexture).copy(false).root) as BlockMesh[];
}

describe("ModelPrototype", () => {
  test("stops following the document once copied", () => {
    const document = new ModelDocument();
    document.addBlock({ name: "Body" });
    const prototype = new ModelPrototype(document.tree, kTexture);
    prototype.copy(false);

    document.addBlock({ name: "Roof" });

    assert.equal(meshes(prototype.copy(false).root).length, 1);
  });

  test("draws each block under the nearest enclosing block, through folders and in any order", () => {
    const document = new ModelDocument();
    document.load({
      nodes: [
        blockAt("child", "limbs", 1),
        { kind: "folder", id: "limbs", parentId: "parent", name: "Limbs" },
        blockAt("parent", null, 0)
      ],
      materials: [],
      animationSets: [],
      referenceImage: null
    });

    const { root } = new ModelPrototype(document.tree, kTexture).copy(false);
    const [parent] = root.children;
    const child = parent.children.find((object) => !(object instanceof THREE.Mesh));

    assert.equal(root.children.length, 1);
    assert.equal(parent.position.x, 0);
    assert.equal(child?.position.x, 1);
    assert.equal(meshes(root).length, 2);
  });

  test("places each block around its pivot with its shape", () => {
    const document = new ModelDocument();
    document.addBlock({
      name: "Sail",
      shape: { type: "plane" },
      transform: BlockTransform.create({ pivotOffset: { x: 0, y: 1, z: 0 } })
    });

    const [mesh] = onlyMeshes(document);

    assert.equal(mesh.position.y, -1);
    assert.equal(mesh.geometry.getAttribute("position").count, 4);
  });

  test("paints a block with its material, and the default surface without one", () => {
    const document = new ModelDocument();
    const glass = document.addMaterial({
      name: "Glass",
      surface: MaterialSurface.create({ opacity: 0.5 })
    });
    assert.ok(glass !== null);
    document.addBlock({ name: "Pane", materialId: glass });
    document.addBlock({ name: "Wall" });

    const [pane, wall] = onlyMeshes(document);

    assert.equal(pane.material.opacity, 0.5);
    assert.equal(pane.material.transparent, true);
    assert.equal(wall.material.opacity, 1);
    assert.equal(wall.material.transparent, false);
  });

  test("maps block UVs into the texture", () => {
    const document = new ModelDocument();
    document.addBlock({
      name: "Torso",
      uv: { state: "stacked", rect: { x: 16, y: 0, width: 16, height: 16 } }
    });

    const [mesh] = onlyMeshes(document);
    const u = mesh.geometry.getAttribute("uv").getX(0);

    assert.equal(mesh.material.map, kTexture.map);
    assert.ok(u >= 16 / 64 && u <= 32 / 64);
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
