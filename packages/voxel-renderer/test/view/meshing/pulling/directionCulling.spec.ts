// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { PulledChunkGeometry } from "../../../../src/view/meshing/index.ts";
import { rasterizedSide } from "../../../../src/view/meshing/pulling/directionCulling.ts";
import {
  buildGeometries,
  makeMeshFixture,
  place
} from "../../../helpers/meshFixture.ts";
import {
  RAMP_ID,
  STAIR_ID
} from "../../../helpers/ids.ts";

// CONSTANTS
const kTransforms = 32;
const kFacingEpsilon = 1e-6;
const kCorners = [
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3()
];
const kNormal = new THREE.Vector3();
const kToEye = new THREE.Vector3();
const kSideNames = new Map<THREE.Side, string>([
  [THREE.FrontSide, "front"],
  [THREE.BackSide, "back"],
  [THREE.DoubleSide, "double"]
]);

type Facing = "toward" | "away" | "edge-on";

function transformedGeometry(): PulledChunkGeometry {
  const fixture = makeMeshFixture({ chunkSize: 16 });
  for (let transform = 0; transform < kTransforms; transform++) {
    const x = (transform % 8) * 2;
    const z = Math.floor(transform / 8) * 2;
    place(fixture, [x, 0, z], RAMP_ID, transform);
    place(fixture, [x, 2, z], STAIR_ID, transform);
    place(fixture, [x, 4, z + 8]);
  }
  const [geometry] = buildGeometries(fixture).values();

  return geometry;
}

function perspective(
  x: number,
  y: number,
  z: number
): THREE.Camera {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, y, z);
  camera.lookAt(8, 3, 8);
  camera.updateMatrixWorld();

  return camera;
}

function orthographic(
  x: number,
  y: number,
  z: number
): THREE.Camera {
  const camera = new THREE.OrthographicCamera();
  camera.position.set(x, y, z).normalize().multiplyScalar(50);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  return camera;
}

function selectedFaces(
  geometry: PulledChunkGeometry,
  camera: THREE.Camera,
  matrixWorld: THREE.Matrix4,
  side: THREE.Side
): Set<number> {
  const records: number[] = [];
  geometry.selectFacing(camera, matrixWorld, side, records);
  const faces = new Set<number>();
  for (const record of records) {
    const first = geometry.ranges.firstFace(record);
    const last = first + geometry.ranges.faces(record);
    for (let face = first; face < last; face++) {
      faces.add(face);
    }
  }

  return faces;
}

function windingNormal(
  geometry: PulledChunkGeometry,
  face: number,
  matrixWorld: THREE.Matrix4
): THREE.Vector3 {
  kCorners.forEach((corner, index) => {
    geometry.copyCornerTo(face, index, corner).applyMatrix4(matrixWorld);
  });
  kNormal.set(0, 0, 0);
  for (let index = 0; index < kCorners.length; index++) {
    const a = kCorners[index];
    const b = kCorners[(index + 1) % kCorners.length];
    kNormal.x += (a.y - b.y) * (a.z + b.z);
    kNormal.y += (a.z - b.z) * (a.x + b.x);
    kNormal.z += (a.x - b.x) * (a.y + b.y);
  }

  return kNormal;
}

function facing(
  geometry: PulledChunkGeometry,
  face: number,
  camera: THREE.Camera,
  matrixWorld: THREE.Matrix4
): Facing {
  const normal = windingNormal(geometry, face, matrixWorld);
  if (camera instanceof THREE.OrthographicCamera) {
    kToEye.setFromMatrixColumn(camera.matrixWorld, 2);
  }
  else {
    kToEye.setFromMatrixPosition(camera.matrixWorld).sub(kCorners[0]);
  }
  const dot = normal.dot(kToEye) / (normal.length() * kToEye.length());
  if (dot > kFacingEpsilon) {
    return "toward";
  }

  return dot < -kFacingEpsilon ? "away" : "edge-on";
}

function rasterizes(
  side: THREE.Side,
  facingCamera: Facing
): boolean {
  if (facingCamera === "edge-on") {
    return false;
  }
  if (side === THREE.DoubleSide) {
    return true;
  }

  return (facingCamera === "toward") === (side === THREE.FrontSide);
}

function axisAligned(
  normal: THREE.Vector3
): boolean {
  const components = normal.toArray().map(Math.abs).sort((a, b) => a - b);

  return components[1] <= components[2] * kFacingEpsilon;
}

const kCameras = [
  { name: "a perspective eye past every corner", camera: perspective(-10, 20, -10) },
  { name: "a perspective eye below and past the far corner", camera: perspective(30, -10, 30) },
  { name: "a perspective eye inside the chunk's X slab", camera: perspective(7.5, 20, -10) },
  { name: "a perspective eye on the chunk's maximum X plane", camera: perspective(13, 10, 30) },
  { name: "a perspective eye inside the chunk", camera: perspective(7.5, 1.5, 7.5) },
  { name: "an orthographic view from above at an angle", camera: orthographic(0.3, 1, 0.2) },
  { name: "an orthographic view along the Y axis", camera: orthographic(0, 1, 0) },
  { name: "an orthographic view from below", camera: orthographic(-1, -0.5, 0.4) }
];
const kPlacements = [
  {
    name: "an offset chunk",
    matrix: new THREE.Matrix4().makeTranslation(-3, 0, 2)
  },
  {
    name: "a turned and offset chunk",
    matrix: new THREE.Matrix4()
      .makeRotationY(Math.PI / 2)
      .setPosition(4, -2, 1)
  }
];

describe("PulledChunkGeometry - direction culling", () => {
  const geometry = transformedGeometry();

  for (const { name, camera } of kCameras) {
    for (const placement of kPlacements) {
      for (const [side, sideName] of kSideNames) {
        it(`draws every face a ${sideName}-sided material shows to ${name} on ${placement.name}`, () => {
          const selected = selectedFaces(geometry, camera, placement.matrix, side);

          for (let face = 0; face < geometry.faceCount; face++) {
            const facingCamera = facing(geometry, face, camera, placement.matrix);
            if (rasterizes(side, facingCamera)) {
              assert.ok(selected.has(face), `face ${face} is ${facingCamera} the camera but skipped`);
            }
          }
        });
      }
    }
  }

  it("skips every axis-aligned face turned away from an eye past every corner", () => {
    const camera = perspective(-10, 20, -10);
    const matrix = new THREE.Matrix4();
    const selected = selectedFaces(geometry, camera, matrix, THREE.FrontSide);

    let skipped = 0;
    for (let face = 0; face < geometry.faceCount; face++) {
      const turnedAway = facing(geometry, face, camera, matrix) === "away";
      if (turnedAway && axisAligned(windingNormal(geometry, face, matrix))) {
        assert.ok(!selected.has(face), `face ${face} is turned away but drawn`);
        skipped++;
      }
    }
    assert.ok(skipped > 0);
  });
});

describe("rasterizedSide", () => {
  function material(
    side: THREE.Side,
    options: Partial<Pick<THREE.Material, "shadowSide" | "allowOverride">> = {}
  ): THREE.Material {
    return Object.assign(new THREE.MeshBasicMaterial({ side }), options);
  }

  function sceneWith(
    override: THREE.Material | null
  ): THREE.Scene {
    const scene = new THREE.Scene();
    scene.overrideMaterial = override;

    return scene;
  }

  const kShadowPass = Object.assign(new THREE.MeshBasicMaterial(), {
    isShadowPassMaterial: true
  });
  const kCases = [
    {
      name: "the material's side without an override",
      scene: sceneWith(null),
      material: material(THREE.FrontSide),
      shadowMapType: THREE.PCFShadowMap,
      expected: THREE.FrontSide
    },
    {
      name: "the override's side outside the shadow pass",
      scene: sceneWith(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
      material: material(THREE.FrontSide),
      shadowMapType: THREE.PCFShadowMap,
      expected: THREE.DoubleSide
    },
    {
      name: "the material's side when it refuses overrides",
      scene: sceneWith(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
      material: material(THREE.BackSide, { allowOverride: false }),
      shadowMapType: THREE.PCFShadowMap,
      expected: THREE.BackSide
    },
    {
      name: "the material's shadowSide in the shadow pass",
      scene: sceneWith(kShadowPass),
      material: material(THREE.FrontSide, { shadowSide: THREE.DoubleSide }),
      shadowMapType: THREE.PCFShadowMap,
      expected: THREE.DoubleSide
    },
    {
      name: "the flipped side in a PCF shadow pass",
      scene: sceneWith(kShadowPass),
      material: material(THREE.FrontSide),
      shadowMapType: THREE.PCFShadowMap,
      expected: THREE.BackSide
    },
    {
      name: "both sides of a double-sided material in a PCF shadow pass",
      scene: sceneWith(kShadowPass),
      material: material(THREE.DoubleSide),
      shadowMapType: THREE.PCFShadowMap,
      expected: THREE.DoubleSide
    },
    {
      name: "the material's side in a VSM shadow pass",
      scene: sceneWith(kShadowPass),
      material: material(THREE.FrontSide),
      shadowMapType: THREE.VSMShadowMap,
      expected: THREE.FrontSide
    }
  ];

  for (const { name, scene, material: drawn, shadowMapType, expected } of kCases) {
    it(`rasterizes ${name}`, () => {
      assert.equal(rasterizedSide(scene, drawn, shadowMapType), expected);
    });
  }
});
