// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { MaterialSurface } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { BlockBatch } from "#src/scene/blocks/BlockBatch.ts";
import { createBlock } from "./blockHelpers.ts";

function createFixture(
  count = 2
) {
  const scene = new THREE.Scene();
  const batch = new BlockBatch(scene);
  const blocks = Array.from({ length: count }, () => createBlock());

  return {
    blocks,
    scene,
    batch,
    draw(selected: string | null = null) {
      batch.update(blocks, selected);
    },
    mergedMesh() {
      assert.equal(scene.children.length, 1);
      const [mesh] = scene.children;
      assert.ok(mesh instanceof THREE.Mesh);

      return mesh;
    }
  };
}

describe("BlockBatch", () => {
  test("draws 32 boxes as a single geometry without material groups", () => {
    const { blocks, draw, mergedMesh } = createFixture(32);
    const vertices = blocks[0].mesh.geometry.getAttribute("position").count;

    draw();

    const { geometry } = mergedMesh();
    assert.equal(geometry.groups.length, 0);
    assert.equal(geometry.getAttribute("position").count, blocks.length * vertices);
    assert.ok(blocks.every((block) => !block.mesh.material.visible));
  });

  test("keeps the original meshes pickable", () => {
    const { blocks, draw } = createFixture();
    const ray = new THREE.Raycaster(
      new THREE.Vector3(0, 0, 2),
      new THREE.Vector3(0, 0, -1)
    );

    draw();

    assert.ok(ray.intersectObject(blocks[0].mesh, false).length > 0);
  });

  test("draws the selected block separately and restores all blocks on disposal", () => {
    const { blocks, batch, scene, draw } = createFixture(3);
    const [selected, other] = blocks;
    draw();

    draw(selected.uuid);

    assert.ok(selected.mesh.material.visible);
    assert.ok(!other.mesh.material.visible);
    assert.equal(scene.children.length, 1);

    batch.dispose();

    assert.ok(blocks.every((block) => block.mesh.material.visible));
    assert.equal(scene.children.length, 0);
  });

  test("shares the texture and shading nodes of the original material", () => {
    const { blocks, draw, mergedMesh } = createFixture();
    const texture = new THREE.Texture();
    for (const block of blocks) {
      block.texture = texture;
    }

    draw();

    const { material } = mergedMesh();
    assert.equal(material.map, texture);
    assert.equal(material.colorNode, blocks[0].mesh.material.colorNode);
    assert.equal(material.outputNode, blocks[0].mesh.material.outputNode);

    texture.dispose();
  });

  test("releases boxes that no longer share a texture", () => {
    const { blocks, scene, draw } = createFixture();
    const texture = new THREE.Texture();
    draw();

    blocks[0].texture = texture;
    draw();

    assert.equal(scene.children.length, 0);
    assert.ok(blocks.every((block) => block.mesh.material.visible));

    texture.dispose();
  });

  test("leaves custom surfaces out of the default batch", () => {
    const { blocks, draw } = createFixture(3);
    const [custom, other] = blocks;
    draw();

    custom.surface = MaterialSurface.create({ opacity: 0.5 });
    draw();

    assert.ok(custom.mesh.material.visible);
    assert.ok(!other.mesh.material.visible);
  });

  test("moves child vertices with the parent without replacing the mesh", () => {
    const { blocks, draw, mergedMesh } = createFixture();
    const [parent, child] = blocks;
    parent.node.add(child.node);
    draw();
    const mesh = mergedMesh();

    parent.node.position.x = 5;
    draw();

    assert.equal(mergedMesh(), mesh);
    assert.equal(mesh.geometry.boundingSphere.center.x, 5);
  });

  test("picks up UV edits on the original geometry", () => {
    const { blocks, draw, mergedMesh } = createFixture();
    const uv = blocks[0].mesh.geometry.getAttribute("uv");
    draw();

    uv.setX(0, 0.25);
    uv.needsUpdate = true;
    draw();

    assert.equal(mergedMesh().geometry.getAttribute("uv").getX(0), 0.25);
  });

  test("removes the batch when only one box remains visible", () => {
    const { blocks, scene, draw } = createFixture();
    draw();

    blocks[1].visible = false;
    draw();

    assert.ok(blocks[0].mesh.material.visible);
    assert.equal(scene.children.length, 0);
  });
});
