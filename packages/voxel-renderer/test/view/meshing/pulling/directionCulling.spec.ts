// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { PulledChunkGeometry } from "../../../../src/view/meshing/index.ts";
import { rasterizedSide } from "../../../../src/view/meshing/pulling/directionCulling.ts";
import {
  firstGeometry,
  makeMeshFixture,
  place
} from "../../../helpers/meshFixture.ts";
import { RAMP_ID, STAIR_ID } from "../../../helpers/ids.ts";

// CONSTANTS
const kEpsilon = 1e-6;
const { FrontSide, BackSide, DoubleSide } = THREE;

function makeGeometry(): PulledChunkGeometry {
  const fixture = makeMeshFixture({ chunkSize: 16 });
  for (let transform = 0; transform < 32; transform++) {
    const x = (transform % 8) * 2;
    const z = Math.floor(transform / 8) * 2;
    place(fixture, [x, 0, z], RAMP_ID, transform);
    place(fixture, [x, 2, z], STAIR_ID, transform);
    place(fixture, [x, 4, z + 8]);
  }

  return firstGeometry(fixture);
}

function aim<TCamera extends THREE.Camera>(
  camera: TCamera,
  position: [number, number, number],
  target: [number, number, number]
): TCamera {
  camera.position.set(...position);
  camera.lookAt(...target);
  camera.updateMatrixWorld();

  return camera;
}

function perspective(
  ...position: [number, number, number]
): THREE.Camera {
  return aim(new THREE.PerspectiveCamera(), position, [8, 3, 8]);
}

function orthographic(
  ...position: [number, number, number]
): THREE.Camera {
  return aim(new THREE.OrthographicCamera(), position, [0, 0, 0]);
}

function selectFaces(
  geometry: PulledChunkGeometry,
  camera: THREE.Camera,
  matrix: THREE.Matrix4,
  side: THREE.Side
): Set<number> {
  const records: number[] = [];
  geometry.selectFacing(camera, matrix, side, records);

  return new Set(records.flatMap((record) => Array.from(
    { length: geometry.ranges.faces(record) },
    (_, index) => geometry.ranges.firstFace(record) + index
  )));
}

function measureFace(
  geometry: PulledChunkGeometry,
  face: number,
  camera: THREE.Camera,
  matrix: THREE.Matrix4
): { facing: number; axisAligned: boolean; } {
  const corners = [0, 1, 2, 3].map(
    (corner) => geometry.copyCornerTo(face, corner, new THREE.Vector3()).applyMatrix4(matrix)
  );
  const normal = new THREE.Vector3();
  corners.forEach((corner, index) => {
    normal.add(corner.clone().cross(corners[(index + 1) % corners.length]));
  });
  normal.normalize();
  const toEye = camera instanceof THREE.OrthographicCamera ?
    new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2) :
    camera.position.clone().sub(corners[0]).normalize();
  const dot = normal.dot(toEye);

  return {
    facing: Math.abs(dot) > kEpsilon ? Math.sign(dot) : 0,
    axisAligned: normal.toArray().some((value) => Math.abs(value) > 1 - kEpsilon)
  };
}

describe("PulledChunkGeometry direction culling", () => {
  const geometry = makeGeometry();
  const moved = new THREE.Matrix4().makeTranslation(-3, 0, 2);
  const turned = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(4, -2, 1);

  it("draws every face a material side shows, wherever the eye and chunk are", () => {
    const cameras: Record<string, THREE.Camera> = {
      "past every corner": perspective(-10, 20, -10),
      "below and past the far corner": perspective(30, -10, 30),
      "inside the chunk's X slab": perspective(7.5, 20, -10),
      "on the chunk's maximum X plane": perspective(13, 10, 30),
      "inside the chunk": perspective(7.5, 1.5, 7.5),
      "orthographic from above at an angle": orthographic(15, 50, 10),
      "orthographic along the Y axis": orthographic(0, 50, 0),
      "orthographic from below": orthographic(-50, -25, 20),
      "of no known projection": aim(new THREE.Camera(), [-10, 20, -10], [8, 3, 8])
    };
    for (const [name, camera] of Object.entries(cameras)) {
      for (const matrix of [moved, turned]) {
        const facings = Array.from(
          { length: geometry.faceCount },
          (_, face) => measureFace(geometry, face, camera, matrix).facing
        );
        for (const [side, shown] of [[FrontSide, [1]], [BackSide, [-1]], [DoubleSide, [1, -1]]] as const) {
          const selected = selectFaces(geometry, camera, matrix, side);
          const missing = facings.flatMap(
            (facing, face) => (shown.some((sign) => sign === facing) && !selected.has(face) ? face : [])
          );
          assert.deepEqual(missing, [], `side ${side}, eye ${name}`);
        }
      }
    }
  });

  it("skips every axis-aligned face turned away from an eye past every corner", () => {
    const camera = perspective(-10, 20, -10);
    const matrix = new THREE.Matrix4();
    const selected = selectFaces(geometry, camera, matrix, FrontSide);
    let skipped = 0;
    for (let face = 0; face < geometry.faceCount; face++) {
      const { facing, axisAligned } = measureFace(geometry, face, camera, matrix);
      if (facing < 0 && axisAligned) {
        assert.ok(!selected.has(face), `face ${face} is turned away but drawn`);
        skipped++;
      }
    }
    assert.ok(skipped > 0);
  });
});

describe("rasterizedSide", () => {
  it("follows the override and shadow map rules of the renderer", () => {
    const doubled = new THREE.MeshBasicMaterial({ side: DoubleSide });
    const shadowPass = Object.assign(new THREE.MeshBasicMaterial(), { isShadowPassMaterial: true });
    const cases: [
      name: string,
      override: THREE.Material | null,
      side: THREE.Side,
      expected: THREE.Side,
      options?: Partial<THREE.Material>,
      shadowMapType?: THREE.ShadowMapType
    ][] = [
      ["no override", null, FrontSide, FrontSide],
      ["an override outside the shadow pass", doubled, FrontSide, DoubleSide],
      ["a refused override", doubled, BackSide, BackSide, { allowOverride: false }],
      ["a shadowSide", shadowPass, FrontSide, DoubleSide, { shadowSide: DoubleSide }],
      ["a flipped PCF shadow", shadowPass, FrontSide, BackSide],
      ["a double-sided PCF shadow", shadowPass, DoubleSide, DoubleSide],
      ["a VSM shadow", shadowPass, FrontSide, FrontSide, {}, THREE.VSMShadowMap]
    ];
    for (const [name, override, side, expected, options, type = THREE.PCFShadowMap] of cases) {
      const scene = new THREE.Scene();
      scene.overrideMaterial = override;
      const material = Object.assign(new THREE.MeshBasicMaterial({ side }), options);
      assert.equal(rasterizedSide(scene, material, type), expected, name);
    }
  });
});
