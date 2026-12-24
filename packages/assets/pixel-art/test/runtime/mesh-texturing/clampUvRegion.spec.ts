// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { applyUvGeometry } from "#src/runtime/mesh-texturing/applyUvGeometry.ts";
import { clampUvRegion } from "#src/runtime/mesh-texturing/clampUvRegion.ts";
import { MaterialTintNode } from "#src/runtime/mesh-texturing/MaterialTintNode.ts";
import {
  FACE_UVS,
  readRegion,
  uvGeometry
} from "../../helpers/runtime/geometry.ts";

function clampedMaterial(
  map: THREE.Texture | null,
  geometry = uvGeometry(FACE_UVS)
): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial();
  clampUvRegion(new THREE.Mesh(geometry, material), map);

  return material;
}

describe("clampUvRegion", () => {
  test("adds unclamped attributes to a geometry, and keeps those it has", () => {
    const geometry = uvGeometry(FACE_UVS);
    clampedMaterial(null, geometry);
    assert.ok(readRegion(geometry, 3)[0] < -1000);

    applyUvGeometry(
      geometry,
      Float32Array.from(FACE_UVS),
      { x: 16, y: 8, width: 16, height: 8 },
      { x: 64, y: 64 },
      [{ start: 0, count: 4 }]
    );
    clampedMaterial(null, geometry);
    assert.deepEqual(readRegion(geometry, 0), [16.5, 48.5, 31.5, 55.5]);
  });

  test("materials on one map share one shader build, also once moved to it", () => {
    const map = new THREE.Texture();
    const onMap = clampedMaterial(map);
    const moved = clampedMaterial(new THREE.Texture());
    assert.equal(clampedMaterial(map).customProgramCacheKey(), onMap.customProgramCacheKey());
    assert.notEqual(moved.customProgramCacheKey(), onMap.customProgramCacheKey());

    const { version } = moved;
    clampUvRegion(new THREE.Mesh(uvGeometry(FACE_UVS), moved), map);

    assert.equal(moved.map, map);
    assert.equal(moved.version, version + 1);
    assert.equal(moved.customProgramCacheKey(), onMap.customProgramCacheKey());
  });
});

test("MaterialTintNode reads the material color, or white from a colorless one like the shadow pass", () => {
  const tint = new MaterialTintNode();
  const light = new THREE.DirectionalLight();
  const shadowMaterial = new THREE.ShadowNode(light, light.shadow).getShadowMaterial();
  function setup(
    material: THREE.Material
  ): THREE.Node {
    return tint.setup({ material } as unknown as THREE.NodeBuilder);
  }

  assert.ok(!("color" in shadowMaterial));
  assert.equal(setup(shadowMaterial), tint.colorless);
  assert.equal(setup(new THREE.MeshStandardNodeMaterial()), tint.color);
});
