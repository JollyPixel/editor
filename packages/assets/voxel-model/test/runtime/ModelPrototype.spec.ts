// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  BlockNet,
  BlockTransform,
  MaterialSurface,
  type BlockNodeJSON,
  type ModelTree
} from "#src/model/index.ts";
import type { BlockMesh } from "#src/runtime/blocks/BlockBody.ts";
import { ModelPrototype } from "#src/runtime/ModelPrototype.ts";
import {
  blockAdded,
  createTree,
  folderAdded,
  material
} from "../helpers/commands.ts";

// CONSTANTS
const kTexture = {
  map: new THREE.Texture(),
  size: () => {
    return { x: 64, y: 64 };
  }
};
const kGlass = MaterialSurface.create({
  color: "#ff0000",
  opacity: 0.5,
  roughness: 0.2,
  metalness: 0.3,
  emissive: "#00ff00",
  emissiveIntensity: 2
});

function meshes(
  root: THREE.Object3D
): BlockMesh[] {
  const found: BlockMesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      found.push(object);
    }
  });

  return found;
}

function houseTree(): ModelTree {
  return createTree(
    { action: "material-added", material: { ...material("glass"), surface: kGlass } },
    blockAdded("body"),
    blockAdded("roof", null, { transform: BlockTransform.create({ position: { x: 0, y: 1, z: 0 } }) }),
    blockAdded("window", null, { materialId: "glass" })
  );
}

function onlyMesh(
  fields: Partial<BlockNodeJSON>
): BlockMesh {
  return meshes(new ModelPrototype(createTree(blockAdded("a", null, fields)), kTexture).copy(false).root)[0];
}

function vertexCount(
  drawn: readonly BlockMesh[]
): number {
  return drawn.reduce((sum, { geometry }) => sum + geometry.getAttribute("position").count, 0);
}

describe("ModelPrototype", () => {
  test("draws each block under the nearest enclosing block, through folders", () => {
    const transform = BlockTransform.create({ position: { x: 1, y: 0, z: 0 } });
    const tree = createTree(
      blockAdded("child", null, { transform }),
      blockAdded("parent"),
      folderAdded("limbs", "parent"),
      { action: "node-moved", id: "child", parentId: "limbs", transforms: [] }
    );

    const { root } = new ModelPrototype(tree, kTexture).copy(false);
    const [parent] = root.children;
    const child = parent.children.find((object) => !(object instanceof THREE.Mesh));

    assert.equal(root.children.length, 1);
    assert.deepEqual([parent.position.x, child?.position.x], [0, 1]);
    assert.equal(meshes(root).length, 2);
  });

  test("places a block around its pivot, turned, scaled, sized and mapped into the texture", () => {
    const mesh = onlyMesh({
      shape: { type: "plane" },
      transform: {
        position: { x: 1, y: 2, z: 3 },
        pivotOffset: { x: 0, y: 1, z: 0 },
        size: { x: 4, y: 1, z: 2 },
        scale: { x: 1, y: 2, z: 1 },
        rotation: { x: 0, y: 0.5, z: 0 }
      },
      uv: BlockNet.create({ x: 16, y: 0 }, { type: "plane" })
    });
    const { geometry, material: { map }, parent } = mesh;
    const uv = geometry.getAttribute("uv");
    const us = Array.from({ length: uv.count }, (_, index) => uv.getX(index));

    assert.deepEqual(parent?.position.toArray(), [1, 2, 3]);
    assert.deepEqual(parent?.scale.toArray(), [1, 2, 1]);
    assert.equal(parent?.rotation.y, 0.5);
    assert.equal(mesh.position.y, -1);
    assert.deepEqual(geometry.boundingBox?.max.toArray(), [2, 0, 1]);
    assert.equal(map, kTexture.map);
    assert.deepEqual([Math.min(...us), Math.max(...us)], [16 / 64, 32 / 64]);
  });

  test("paints each block with its material, blocks with the same surface sharing one", () => {
    const [body, roof, window] = meshes(new ModelPrototype(houseTree(), kTexture).copy(false).root)
      .map((mesh) => mesh.material);

    assert.equal(body, roof);
    assert.deepEqual([body.opacity, body.transparent, body.depthWrite], [1, false, true]);
    assert.deepEqual([window.opacity, window.transparent, window.depthWrite], [0.5, true, false]);
    assert.deepEqual([window.roughness, window.metalness, window.emissiveIntensity], [0.2, 0.3, 2]);
    assert.equal(window.color.getHexString(), "ff0000");
    assert.equal(window.emissive.getHexString(), "00ff00");
  });

  test("copies share what they draw but not their shadow flags, and leave their parent on dispose", () => {
    const tree = houseTree();
    const prototype = new ModelPrototype(tree, kTexture);
    const caster = prototype.copy(false);
    tree.apply(blockAdded("late"));
    const receiver = prototype.copy(false);
    const [left, right] = [caster, receiver].map(({ root }) => meshes(root));

    assert.equal(left.length, 3);
    for (const [index, mesh] of left.entries()) {
      assert.notEqual(mesh, right[index]);
      assert.equal(mesh.geometry, right[index].geometry);
      assert.equal(mesh.material, right[index].material);
    }

    caster.castShadow = true;
    receiver.receiveShadow = true;
    assert.deepEqual([caster.castShadow, caster.receiveShadow], [true, false]);
    assert.deepEqual([receiver.castShadow, receiver.receiveShadow], [false, true]);
    assert.ok(left.every(({ castShadow, receiveShadow }) => castShadow && !receiveShadow));
    assert.ok(right.every(({ castShadow, receiveShadow }) => !castShadow && receiveShadow));

    const scene = new THREE.Scene().add(caster.root, receiver.root);
    caster.dispose();
    assert.deepEqual(scene.children, [receiver.root]);
  });

  test("a baked copy draws one merged mesh per material, where the blocks stood", () => {
    const prototype = new ModelPrototype(houseTree(), kTexture);
    const { root } = prototype.copy(true);
    const baked = meshes(root);

    assert.equal(baked.length, 2);
    assert.equal(vertexCount(baked), vertexCount(meshes(prototype.copy(false).root)));
    assert.equal(new THREE.Box3().setFromObject(root).max.y, 1.5);
    assert.equal(baked[0].geometry, meshes(prototype.copy(true).root)[0].geometry);
  });

  test("dispose frees every geometry and material once, and the next copy is built anew", () => {
    const prototype = new ModelPrototype(houseTree(), kTexture);
    const drawn = [false, true].flatMap((baked) => meshes(prototype.copy(baked).root));
    const resources = new Set(drawn.flatMap((mesh) => [mesh.geometry, mesh.material]));
    const disposed: unknown[] = [];
    for (const resource of resources) {
      const { dispose } = resource;
      resource.dispose = () => {
        disposed.push(resource);
        dispose.call(resource);
      };
    }

    prototype.dispose();

    assert.equal(disposed.length, resources.size);
    assert.deepEqual(new Set(disposed), resources);
    assert.notEqual(meshes(prototype.copy(false).root)[0].geometry, drawn[0].geometry);
  });
});
