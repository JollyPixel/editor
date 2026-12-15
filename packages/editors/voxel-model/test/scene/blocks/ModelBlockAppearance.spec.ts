// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { MaterialSurface } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { ModelBlock } from "#src/scene/blocks/ModelBlock.ts";
import { FlatShading } from "#src/scene/blocks/FlatShading.ts";
import { NEUTRAL_HIGHLIGHT_COLOR } from "#src/scene/blocks/PivotMarker.ts";
import { createBlock } from "./blockHelpers.ts";

type TexturedMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardNodeMaterial>;

function findPivotMarker(
  block: ModelBlock
): THREE.Sprite | undefined {
  return block.node.children.find(
    (child): child is THREE.Sprite => child.name === "pivot_visual"
  );
}

function findTextureGhost(
  block: ModelBlock
): TexturedMesh | undefined {
  return block.mesh.children.find(
    (child): child is TexturedMesh => child.name === "selection-texture-ghost"
  );
}

describe("ModelBlock selection ghost", () => {
  test("adds a dimmed front-face duplicate drawn only where occluded", () => {
    const block = createBlock();

    block.showSelectionGhost();

    const ghost = findTextureGhost(block);
    assert.equal(ghost?.material.side, THREE.FrontSide);
    assert.equal(ghost?.material.depthTest, true);
    assert.equal(ghost?.material.depthFunc, THREE.GreaterDepth);
    assert.equal(ghost?.material.depthWrite, false);
    assert.equal(ghost?.material.opacity, 0.35);
    assert.equal(ghost?.geometry, block.mesh.geometry);
  });

  test("keeps a single ghost when shown twice", () => {
    const block = createBlock();

    block.showSelectionGhost();
    const first = findTextureGhost(block);
    block.showSelectionGhost();

    assert.equal(findTextureGhost(block), first);
  });

  test("is removed on hide", () => {
    const block = createBlock();
    block.showSelectionGhost();
    const ghost = findTextureGhost(block);

    block.hideSelectionGhost();

    assert.equal(findTextureGhost(block), undefined);
    assert.equal(ghost?.parent, null);
  });

  test("follows texture changes while shown", () => {
    const block = createBlock();
    block.showSelectionGhost();
    const texture = new THREE.Texture();

    block.texture = texture;

    assert.equal(findTextureGhost(block)?.material.map, texture);
  });

  test("skips fully transparent ghosts and restores them on repaint", () => {
    const block = createBlock();
    block.showSelectionGhost();
    const ghost = findTextureGhost(block);
    assert.ok(ghost);

    block.surface = MaterialSurface.create({ opacity: 0 });

    assert.equal(ghost.visible, false);

    block.surface = null;
    assert.equal(ghost.visible, true);

    block.dispose();
  });

  test("takes the block material while shown", () => {
    const block = createBlock();
    block.showSelectionGhost();

    block.surface = MaterialSurface.create({
      opacity: 0.5,
      metalness: 0.7
    });

    const ghost = findTextureGhost(block);
    assert.equal(ghost?.material.opacity, 0.5 * 0.35);
    assert.equal(ghost?.material.metalness, 0.7);
    assert.equal(ghost?.material.depthFunc, THREE.GreaterDepth);
  });

  test("repaints material values in place, without rebuilding any shader", () => {
    const block = createBlock();
    block.showSelectionGhost();
    const ghostMaterial = findTextureGhost(block)?.material;
    const versions = [block.mesh.material.version, ghostMaterial?.version];

    block.surface = MaterialSurface.create({
      color: "#336699",
      roughness: 0.2,
      metalness: 0.5
    });

    assert.ok(findTextureGhost(block)?.material === ghostMaterial);
    assert.deepEqual(
      [block.mesh.material.version, ghostMaterial?.version],
      versions
    );
  });

  test("emphasize does not create a ghost", () => {
    const block = createBlock();

    block.emphasize(0x00ff00);

    assert.equal(findTextureGhost(block), undefined);
  });
});

describe("ModelBlock material", () => {
  test("renders a material and falls back to the default look without one", () => {
    const block = createBlock();
    const surface = MaterialSurface.create({
      color: "#ff0000",
      opacity: 0.4,
      roughness: 0.2,
      emissive: "#00ff00",
      emissiveIntensity: 2
    });

    block.surface = surface;

    const target = block.mesh.material;
    assert.deepEqual(block.surface, surface);
    assert.equal(target.color.getHexString(), "ff0000");
    assert.equal(target.opacity, 0.4);
    assert.equal(target.transparent, true);
    assert.equal(target.depthWrite, false);
    assert.equal(target.roughness, 0.2);
    assert.equal(target.emissive.getHexString(), "00ff00");
    assert.equal(target.emissiveIntensity, 2);

    block.surface = null;

    assert.equal(block.surface, null);
    assert.equal(target.color.getHexString(), "ffffff");
    assert.equal(target.opacity, 1);
    assert.equal(target.transparent, false);
    assert.equal(target.depthWrite, true);
    assert.equal(target.roughness, 1);
  });
});

describe("ModelBlock shading", () => {
  test("switches to flat without rebuilding its materials", () => {
    const shading = new FlatShading();
    const block = new ModelBlock({ flatShading: shading });
    block.showSelectionGhost();
    const ghost = findTextureGhost(block);
    const versions = [block.mesh.material.version, ghost?.material.version];

    shading.flat = true;

    assert.deepEqual(
      [block.mesh.material.version, ghost?.material.version],
      versions
    );
  });

  test("glows only with an emissive colour and intensity", () => {
    const block = createBlock();
    assert.equal(block.glows, false);

    block.surface = MaterialSurface.create({ emissive: "#ff8800", emissiveIntensity: 2 });
    assert.equal(block.glows, true);

    block.surface = MaterialSurface.create({ emissive: "#ff8800", emissiveIntensity: 0 });
    assert.equal(block.glows, false);
  });
});

describe("ModelBlock emphasis", () => {
  test("shows and tints the pivot marker on emphasize, hides it again on clear", () => {
    const block = createBlock();
    assert.equal(findPivotMarker(block)?.visible, false);

    block.emphasize(0x00ff00);
    assert.equal(findPivotMarker(block)?.visible, true);
    assert.equal(findPivotMarker(block)?.material.color.getHex(), 0x00ff00);

    block.clearEmphasis();
    assert.equal(findPivotMarker(block)?.visible, false);
  });

  test("keeps the local pivot marker visible after a peer's emphasis clears", () => {
    const block = createBlock();

    block.pivotMarkerVisible = true;
    block.emphasize(0x00ff00, "bob");
    block.clearEmphasis("bob");

    assert.equal(block.pivotMarkerVisible, true);
    assert.equal(findPivotMarker(block)?.visible, true);
    assert.equal(findPivotMarker(block)?.material.color.getHex(), NEUTRAL_HIGHLIGHT_COLOR);
  });

  test("falls back to the remaining peer's color when one of two peers clears", () => {
    const block = createBlock();

    block.emphasize(0xff0000, "bob");
    block.emphasize(0x0000ff, "cleo");
    block.clearEmphasis("cleo");

    assert.equal(findPivotMarker(block)?.material.color.getHex(), 0xff0000);

    block.clearEmphasis("bob");
    assert.equal(findPivotMarker(block)?.visible, false);
  });
});
