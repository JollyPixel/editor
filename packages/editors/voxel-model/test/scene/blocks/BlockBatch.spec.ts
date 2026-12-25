// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { MaterialSurface } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { BlockBatch } from "#src/scene/blocks/BlockBatch.ts";
import type { ModelBlock } from "#src/scene/blocks/ModelBlock.ts";
import { createBlock } from "../../fixtures/blocks.ts";

function createFixture(
  count: number
) {
  const scene = new THREE.Scene();
  const batch = new BlockBatch(scene);
  const blocks = Array.from({ length: count }, () => createBlock());
  batch.update(blocks, null);

  return {
    blocks,
    scene,
    batch,
    draw: () => batch.update(blocks, null),
    apart: () => blocks.map((block) => block.mesh.material.visible),
    mergedMesh() {
      const [mesh] = scene.children;
      assert.ok(mesh instanceof THREE.Mesh);

      return mesh;
    }
  };
}

describe("BlockBatch", () => {
  test("draws boxes as one ungrouped geometry, with their meshes still pickable", () => {
    const { blocks, apart, mergedMesh } = createFixture(32);
    const [{ mesh }] = blocks;
    const { geometry } = mergedMesh();
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 2), new THREE.Vector3(0, 0, -1));

    assert.equal(geometry.groups.length, 0);
    assert.equal(
      geometry.getAttribute("position").count,
      32 * mesh.geometry.getAttribute("position").count
    );
    assert.ok(apart().every((visible) => !visible));
    assert.ok(ray.intersectObject(mesh, false).length > 0);
  });

  test("shares the texture and shading nodes of the original material", () => {
    const { blocks, draw, mergedMesh } = createFixture(2);
    const texture = new THREE.Texture();
    for (const block of blocks) {
      block.texture = texture;
    }

    draw();

    const { map, colorNode, outputNode } = mergedMesh().material;
    const original = blocks[0].mesh.material;
    assert.ok(map === texture);
    assert.ok(colorNode === original.colorNode && outputNode === original.outputNode);
  });

  test("leaves out the selected block, then draws every block again on dispose", () => {
    const { blocks, batch, scene, apart, mergedMesh } = createFixture(3);

    batch.update(blocks, blocks[0].uuid);
    assert.deepEqual(apart(), [true, false, false]);
    assert.equal(scene.children.length, 1);

    let disposed = 0;
    mergedMesh().geometry.addEventListener("dispose", () => disposed++);
    batch.dispose();
    assert.deepEqual(apart(), [true, true, true]);
    assert.deepEqual([scene.children.length, disposed], [0, 1]);
  });

  test("leaves out a block that no longer looks like the others", () => {
    const changes: [string, (block: ModelBlock) => void][] = [
      ["material", (block) => {
        block.surface = MaterialSurface.create({ opacity: 0.5 });
      }],
      ["shape", (block) => block.rebuild({ shape: { type: "plane" } })],
      ["reflection", (block) => {
        block.scale = new THREE.Vector3(-1, 1, 1);
      }],
      ["texture", (block) => {
        block.texture = new THREE.Texture();
      }],
      ["hidden", (block) => {
        block.visible = false;
      }]
    ];

    for (const [name, change] of changes) {
      const trio = createFixture(3);
      change(trio.blocks[2]);
      trio.draw();
      assert.deepEqual(trio.apart(), [false, false, true], name);

      const pair = createFixture(2);
      change(pair.blocks[1]);
      pair.draw();
      assert.deepEqual(pair.apart(), [true, true], `${name}, one box left`);
      assert.equal(pair.scene.children.length, 0, name);
    }
  });

  test("moves child vertices with the parent in the same mesh, and picks up UV edits", () => {
    const { blocks, draw, mergedMesh } = createFixture(2);
    const [parent, child] = blocks;
    const mesh = mergedMesh();
    parent.node.add(child.node);

    parent.node.position.x = 5;
    draw();
    assert.ok(mergedMesh() === mesh);
    assert.equal(mesh.geometry.boundingSphere.center.x, 5);

    const uv = parent.mesh.geometry.getAttribute("uv");
    uv.setX(0, 0.25);
    uv.needsUpdate = true;
    draw();
    assert.equal(mergedMesh().geometry.getAttribute("uv").getX(0), 0.25);
  });
});
