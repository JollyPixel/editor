// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  PreviewFraming,
  boundsCorners
} from "../../../src/preview/page/PreviewFraming.ts";

// CONSTANTS
const kFov = 35;
const kPitch = 0.5;
const kYaw = Math.PI / 4;
const kDirection = new THREE.Vector3().setFromSphericalCoords(
  1,
  (Math.PI / 2) - kPitch,
  kYaw
);
const kEdge = 1 / 1.05;
const kEpsilon = 1e-6;

interface Projection {
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
  depths: number[];
}

function block(
  min: [number, number, number],
  max: [number, number, number]
): THREE.Mesh {
  const size = new THREE.Vector3(...max).sub(new THREE.Vector3(...min));
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z));
  mesh.position.set(...new THREE.Vector3(...min).addScaledVector(size, 0.5).toArray());

  return mesh;
}

function group(
  ...children: THREE.Object3D[]
): THREE.Group {
  const root = new THREE.Group();
  root.add(...children);

  return root;
}

function project(
  camera: THREE.PerspectiveCamera,
  points: Iterable<THREE.Vector3>
): Projection {
  camera.updateMatrixWorld();
  const projection: Projection = {
    maxX: -Infinity,
    maxY: -Infinity,
    minX: Infinity,
    minY: Infinity,
    depths: []
  };
  for (const point of points) {
    const ndc = point.clone().project(camera);
    projection.maxX = Math.max(projection.maxX, ndc.x);
    projection.maxY = Math.max(projection.maxY, ndc.y);
    projection.minX = Math.min(projection.minX, ndc.x);
    projection.minY = Math.min(projection.minY, ndc.y);
    projection.depths.push(ndc.z);
  }

  return projection;
}

function largestSpan(
  { maxX, maxY, minX, minY }: Projection
): number {
  return Math.max(maxX - minX, maxY - minY);
}

function framed(
  object: THREE.Object3D,
  aspect?: number
): Projection {
  const points = Array.from(boundsCorners(object));
  const framing = new PreviewFraming(points, kDirection);
  const camera = new THREE.PerspectiveCamera(
    kFov,
    aspect ?? framing.aspect(kFov),
    0.1,
    10
  );
  framing.frame(camera);

  return project(camera, points);
}

describe("PreviewFraming", () => {
  for (const [name, object] of [
    ["a flat map", block([0, 0, 0], [64, 2, 64])],
    ["a cube", block([-8, -8, -8], [8, 8, 8])],
    ["a long strip away from the origin", block([100, 4, -30], [108, 5, 34])],
    ["a tower", block([0, 0, 0], [4, 40, 4])],
    ["scattered islands", group(
      block([-20, 0, -1], [-18, 1, 0]),
      block([0, 0, 0], [16, 9, 16]),
      block([-1, 0, 55], [3, 13, 61])
    )]
  ] as const) {
    for (const aspect of [1, undefined]) {
      const shape = aspect === undefined ? "its own shape" : "a square";

      test(`keeps every corner of ${name} inside the margin of ${shape}`, () => {
        const { maxX, maxY, minX, minY } = framed(object, aspect);

        for (const edge of [maxX, maxY, -minX, -minY]) {
          assert.ok(edge <= kEdge + kEpsilon, `${edge} passes the margin`);
        }
      });

      test(`centers ${name} and touches the margin of ${shape}`, () => {
        const { maxX, maxY, minX, minY } = framed(object, aspect);
        const spanX = maxX - minX;
        const spanY = maxY - minY;

        assert.ok(Math.abs(Math.max(spanX, spanY) - (2 * kEdge)) < 1e-4);
        assert.ok(Math.abs(maxX + minX) < 1e-4 || Math.abs(maxY + minY) < 1e-4);
      });

      test(`keeps ${name} between the near and far planes of ${shape}`, () => {
        const { depths } = framed(object, aspect);

        for (const depth of depths) {
          assert.ok(depth > -1 && depth < 1, `${depth} is clipped`);
        }
      });
    }
  }

  test("gives a flat map a wide shape and a tower a tall one", () => {
    const flat = new PreviewFraming(
      boundsCorners(block([0, 0, 0], [64, 2, 64])),
      kDirection
    );
    const tower = new PreviewFraming(
      boundsCorners(block([0, 0, 0], [4, 40, 4])),
      kDirection
    );

    assert.ok(flat.aspect(kFov) > 1.5);
    assert.ok(tower.aspect(kFov) < 0.5);
  });

  test("fills both axes of a frame shaped like the content", () => {
    const { maxX, maxY, minX, minY } = framed(block([0, 0, 0], [64, 2, 64]));

    assert.ok(maxX - minX > 2 * kEdge * 0.99);
    assert.ok(maxY - minY > 2 * kEdge * 0.99);
  });

  test("frames scattered pieces closer than their combined box", () => {
    const islands = group(
      block([-20, 0, -16], [-16, 2, -10]),
      block([40, 0, 50], [47, 2, 60])
    );
    const corners = Array.from(boundsCorners(islands));
    const pieces = new PreviewFraming(corners, kDirection);
    const whole = new PreviewFraming(
      boundsCorners(block([-20, 0, -16], [47, 2, 60])),
      kDirection
    );
    const near = new THREE.PerspectiveCamera(kFov, 1, 0.1, 10);
    const far = new THREE.PerspectiveCamera(kFov, 1, 0.1, 10);
    pieces.frame(near);
    whole.frame(far);

    const spanNear = largestSpan(project(near, corners));
    assert.ok(Math.abs(spanNear - (2 * kEdge)) < 1e-4);
    assert.ok(largestSpan(project(far, corners)) < spanNear * 0.9);
  });

  test("follows the transforms of nested meshes", () => {
    const moved = block([0, 0, 0], [2, 2, 2]);
    const parent = group(moved);
    parent.position.set(100, 0, 0);
    parent.scale.setScalar(2);

    const corners = Array.from(boundsCorners(parent));
    const box = new THREE.Box3().setFromPoints(corners);

    assert.deepEqual(box.min.toArray(), [100, 0, 0]);
    assert.deepEqual(box.max.toArray(), [104, 4, 4]);
  });

  test("reads the bounds of every instance of a batched mesh", () => {
    const batched = new THREE.BatchedMesh(2, 24, 36);
    const geometry = batched.addGeometry(new THREE.BoxGeometry(2, 2, 2));
    batched.setMatrixAt(
      batched.addInstance(geometry),
      new THREE.Matrix4().makeTranslation(10, 0, 0)
    );
    batched.setMatrixAt(
      batched.addInstance(geometry),
      new THREE.Matrix4().makeTranslation(-10, 0, 0)
    );

    const box = new THREE.Box3().setFromPoints(Array.from(boundsCorners(batched)));

    assert.deepEqual(box.min.toArray(), [-11, -1, -1]);
    assert.deepEqual(box.max.toArray(), [11, 1, 1]);
  });

  test("frames content seen straight from above", () => {
    const corners = Array.from(boundsCorners(block([0, 0, 0], [8, 1, 8])));
    const camera = new THREE.PerspectiveCamera(kFov, 1, 0.1, 10);
    new PreviewFraming(corners, new THREE.Vector3(0, 1, 0)).frame(camera);

    const projection = project(camera, corners);
    const { maxX, maxY, minX, minY } = projection;
    for (const edge of [maxX, maxY, -minX, -minY]) {
      assert.ok(edge <= kEdge + kEpsilon, `${edge} passes the margin`);
    }
    assert.ok(Math.abs(largestSpan(projection) - (2 * kEdge)) < 1e-4);
  });

  test("looks from the given direction", () => {
    const framing = new PreviewFraming(
      boundsCorners(block([0, 0, 0], [10, 1, 10])),
      kDirection
    );
    const camera = new THREE.PerspectiveCamera(kFov, 1, 0.1, 10);
    framing.frame(camera);

    const looking = camera.getWorldDirection(new THREE.Vector3());
    assert.ok(looking.dot(kDirection) < -1 + 1e-6);
  });

  test("refuses an object that shows nothing", () => {
    assert.throws(
      () => new PreviewFraming(boundsCorners(new THREE.Group()), kDirection),
      /shows nothing/
    );
  });
});
