// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockNet,
  MaterialSurface
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { at } from "../../fixtures/blocks.ts";
import { createModelFixture } from "../../fixtures/model.ts";

function createMaterialFixture() {
  const fixture = createModelFixture();
  const material = fixture.document.addMaterial({ name: "Glass" });
  assert.ok(material !== null);

  return {
    ...fixture,
    material,
    block: fixture.addBlock({ materialId: material })
  };
}

describe("ModelBlocks projection", () => {
  test("parents a block to the pivot of its nearest block, through folders", () => {
    const { document, scene, blocks, addBlock } = createModelFixture();
    const body = addBlock({ name: "Body", transform: at(1, 2, 3) });
    const parentId = document.addFolder({ name: "Limbs", parentId: body.uuid });
    const arm = addBlock({ parentId });

    assert.deepEqual([...blocks.values()], [body, arm]);
    assert.equal(body.name, "Body");
    assert.deepEqual(body.transform, at(1, 2, 3));
    assert.equal(body.node.parent, scene);
    assert.equal(arm.node.parent, body.node);
    assert.equal(blocks.fromMesh(arm.mesh), arm);
    assert.equal(blocks.fromMesh(arm.node), undefined);
  });

  test("follows renames, transforms and moves of either origin, and drops removed subtrees", () => {
    const { document, blocks, selection, addBlock } = createModelFixture();
    const body = addBlock({ name: "Body" });
    const folderId = document.addFolder({ name: "Limbs" });
    assert.ok(folderId !== null);
    const arm = addBlock({ parentId: folderId });
    const hand = addBlock({ parentId: arm.uuid });

    document.rename(arm.uuid, "Leg");
    document.applyRemote({ action: "node-transformed", id: arm.uuid, transform: at(4) });
    assert.deepEqual([arm.name, arm.position.x], ["Leg", 4]);

    document.move(folderId, body.uuid, {
      transforms: [{ id: arm.uuid, transform: at(-2) }]
    });
    assert.equal(arm.node.parent, body.node);
    assert.equal(arm.position.x, -2);

    selection.select(hand.uuid);
    selection.hover(hand.uuid);
    document.remove(folderId);
    assert.deepEqual([...blocks.values()], [body]);
    assert.equal(blocks.fromMesh(hand.mesh), undefined);
    assert.equal(hand.node.parent, null);
    assert.deepEqual([selection.selected, selection.hovered], [null, null]);
  });

  test("rebuilds every view on a reset, parenting nodes in any order", () => {
    const { document, blocks, addBlock } = createModelFixture();
    const surface = MaterialSurface.create({ metalness: 0.8 });
    const parent = {
      kind: "block" as const,
      id: "parent",
      parentId: null,
      name: "Parent",
      transform: at(0),
      flipAxes: { x: false, y: false, z: false },
      shape: { type: "box" as const },
      uv: BlockNet.create()
    };
    addBlock();

    document.load({
      nodes: [{ ...parent, id: "child", parentId: "parent", materialId: "metal" }, parent],
      materials: [{ kind: "material", id: "metal", parentId: null, name: "Metal", surface }],
      animationSets: [],
      referenceImage: null
    });

    assert.deepEqual(Array.from(blocks.values(), ({ uuid }) => uuid), ["parent", "child"]);
    assert.deepEqual(blocks.get("child")?.surface, surface);
    assert.equal(blocks.get("parent")?.surface, null);
    assert.equal(blocks.get("child")?.node.parent, blocks.get("parent")?.node);
  });

  test("stops following the document once disposed", () => {
    const { document, blocks } = createModelFixture();

    blocks.dispose();
    document.addBlock({ name: "Late" });

    assert.equal(blocks.size, 0);
  });
});

describe("ModelBlocks appearance", () => {
  test("shows a material's previews on its blocks, over a commit and on newly dressed ones", () => {
    const { document, previews, material, block, addBlock } = createMaterialFixture();
    const bare = addBlock();

    previews.set(material, "bob", { roughness: 0.3 });
    assert.deepEqual(block.surface, MaterialSurface.create({ roughness: 0.3 }));
    document.assignMaterial(bare.uuid, material);
    assert.deepEqual(bare.surface, block.surface);
    document.changeMaterial(material, { opacity: 0.5 });
    assert.deepEqual(block.surface, MaterialSurface.create({ opacity: 0.5, roughness: 0.3 }));
    previews.end(material, "bob");
    assert.deepEqual(block.surface, MaterialSurface.create({ opacity: 0.5 }));

    document.removeMaterial(material);
    assert.equal(block.surface, null);
  });

  test("glows while a shown block has a glowing surface, previews included", () => {
    const { document, previews, blocks, material, block } = createMaterialFixture();

    assert.equal(blocks.glows, false);
    previews.set(material, "bob", { emissive: "#ffcc66" });
    assert.equal(blocks.glows, true);
    previews.end(material, "bob");
    assert.equal(blocks.glows, false);

    document.changeMaterial(material, { emissive: "#ffcc66" });
    assert.equal(blocks.glows, true);
    blocks.changeVisibility([block.uuid], false);
    assert.equal(blocks.glows, false);
  });

  test("gives existing and future blocks one texture and one shader cache key", () => {
    const { blocks, addBlock } = createModelFixture();
    const texture = new THREE.Texture();
    const existing = addBlock();

    blocks.texture = texture;
    blocks.lit = false;
    const future = addBlock();

    assert.equal(blocks.lit, false);
    assert.deepEqual([existing.texture, future.texture], [texture, texture]);
    assert.equal(
      existing.mesh.material.customProgramCacheKey(),
      future.mesh.material.customProgramCacheKey()
    );
  });

  test("showOnly hides every other block in a single visibility change", () => {
    const { blocks, addBlock } = createModelFixture();
    const [arm, hand, body] = [addBlock(), addBlock(), addBlock()];
    blocks.changeVisibility([hand.uuid], false);
    const changes: (readonly string[])[] = [];
    blocks.subscribe("blockVisibilityChanged", (uuids) => changes.push(uuids));

    blocks.showOnly([hand.uuid]);

    assert.deepEqual([...blocks.visibleMeshes()], [hand.mesh]);
    assert.deepEqual(changes, [[arm.uuid, hand.uuid, body.uuid]]);
  });
});
