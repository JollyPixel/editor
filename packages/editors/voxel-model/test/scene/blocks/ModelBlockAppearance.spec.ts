// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { MaterialSurface } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { FlatShading } from "#src/scene/blocks/FlatShading.ts";
import { NEUTRAL_HIGHLIGHT_COLOR } from "#src/scene/blocks/PivotMarker.ts";
import {
  createBlock,
  pivotMarker,
  selectionGhost
} from "../../fixtures/blocks.ts";

function ghosted(
  flatShading = new FlatShading()
) {
  const block = createBlock({ flatShading });
  block.showSelectionGhost();
  const ghost = selectionGhost(block);
  assert.ok(ghost);

  return {
    block,
    ghost,
    versions: () => [block.mesh.material.version, ghost.material.version]
  };
}

describe("ModelBlock selection ghost", () => {
  test("adds one dimmed front-face duplicate drawn only where occluded, removed on hide", () => {
    const { block, ghost } = ghosted();
    const { side, depthTest, depthFunc, depthWrite, opacity } = ghost.material;

    assert.deepEqual(
      { side, depthTest, depthFunc, depthWrite, opacity },
      {
        side: THREE.FrontSide,
        depthTest: true,
        depthFunc: THREE.GreaterDepth,
        depthWrite: false,
        opacity: 0.35
      }
    );
    block.showSelectionGhost();
    assert.equal(block.mesh.children.length, 1);
    block.rebuild({ shape: { type: "plane" } });
    assert.equal(ghost.geometry, block.mesh.geometry);

    block.hideSelectionGhost();
    assert.equal(ghost.parent, null);
  });

  test("follows the block's texture and material, hidden while fully transparent", () => {
    const { block, ghost } = ghosted();
    const texture = new THREE.Texture();

    block.texture = texture;
    block.surface = MaterialSurface.create({ opacity: 0.5, metalness: 0.7 });
    assert.equal(ghost.material.map, texture);
    assert.equal(ghost.material.opacity, 0.5 * 0.35);
    assert.equal(ghost.material.metalness, 0.7);
    assert.equal(ghost.material.depthFunc, THREE.GreaterDepth);

    block.surface = MaterialSurface.create({ opacity: 0 });
    assert.equal(ghost.visible, false);
    block.surface = null;
    assert.equal(ghost.visible, true);
  });

  test("repaints values and flattens its shading without rebuilding any shader", () => {
    const shading = new FlatShading();
    const { block, versions } = ghosted(shading);
    const before = versions();

    block.surface = MaterialSurface.create({ color: "#336699", roughness: 0.2, metalness: 0.5 });
    shading.flat = true;

    assert.deepEqual(versions(), before);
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
    function look() {
      const { color, opacity, transparent, depthWrite, roughness, emissive } = block.mesh.material;

      return [
        color.getHexString(),
        opacity,
        transparent,
        depthWrite,
        roughness,
        emissive.getHexString(),
        block.glows
      ];
    }

    block.surface = surface;
    assert.deepEqual(block.surface, surface);
    assert.deepEqual(look(), ["ff0000", 0.4, true, false, 0.2, "00ff00", true]);
    assert.equal(block.mesh.material.emissiveIntensity, 2);

    block.surface = { ...surface, emissiveIntensity: 0 };
    assert.equal(block.glows, false);

    block.surface = null;
    assert.equal(block.surface, null);
    assert.deepEqual(look(), ["ffffff", 1, false, true, 1, "000000", false]);
  });
});

describe("ModelBlock emphasis", () => {
  test("tints the pivot marker for the last peer left, then gives it back to its owner", () => {
    const block = createBlock();
    const marker = pivotMarker(block);
    function shown() {
      return marker.visible && marker.material.color.getHex();
    }

    assert.equal(shown(), false);
    block.emphasize(0xff0000, "bob");
    block.emphasize(0x0000ff, "cleo");
    assert.equal(shown(), 0x0000ff);
    assert.equal(selectionGhost(block), undefined);
    block.clearEmphasis("cleo");
    assert.equal(shown(), 0xff0000);

    block.pivotMarkerVisible = true;
    block.clearEmphasis("bob");
    assert.equal(block.pivotMarkerVisible, true);
    assert.equal(shown(), NEUTRAL_HIGHLIGHT_COLOR);
    block.pivotMarkerVisible = false;
    assert.equal(shown(), false);
  });
});
