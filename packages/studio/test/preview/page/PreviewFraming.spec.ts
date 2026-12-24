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
const kDirection = new THREE.Vector3().setFromSphericalCoords(
  1,
  (Math.PI / 2) - 0.5,
  Math.PI / 4
);
const kSpan = 2 / 1.05;
const kFlat = block([0, 0, 0], [64, 2, 64]);
const kTower = block([0, 0, 0], [4, 40, 4]);

function block(
  min: THREE.Vector3Tuple,
  max: THREE.Vector3Tuple
): THREE.Mesh {
  const box = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...box.getSize(new THREE.Vector3()).toArray())
  );
  box.getCenter(mesh.position);

  return mesh;
}

function group(
  ...children: THREE.Object3D[]
): THREE.Group {
  return new THREE.Group().add(...children);
}

function assertBounds(
  object: THREE.Object3D,
  min: THREE.Vector3Tuple,
  max: THREE.Vector3Tuple
): void {
  const box = new THREE.Box3().setFromPoints([...boundsCorners(object)]);

  assert.deepEqual([box.min.toArray(), box.max.toArray()], [min, max]);
}

function framed(
  object: THREE.Object3D,
  options: { aspect?: number; direction?: THREE.Vector3; shown?: THREE.Object3D; } = {}
) {
  const { direction = kDirection, shown = object } = options;
  const framing = new PreviewFraming(boundsCorners(object), direction);
  const camera = new THREE.PerspectiveCamera(
    kFov,
    options.aspect ?? framing.aspect(kFov),
    0.1,
    10
  );
  framing.frame(camera);
  camera.updateMatrixWorld();
  const { min, max } = new THREE.Box3().setFromPoints(
    Array.from(boundsCorners(shown), (point) => point.clone().project(camera))
  );

  return {
    min,
    max,
    camera,
    width: max.x - min.x,
    height: max.y - min.y,
    span: Math.max(max.x - min.x, max.y - min.y)
  };
}

function assertFits(
  { min, max, span }: ReturnType<typeof framed>
): void {
  for (const edge of [max.x, max.y, -min.x, -min.y]) {
    assert.ok(edge <= (kSpan / 2) + 1e-6, `${edge} passes the margin`);
  }
  assert.ok(Math.abs(span - kSpan) < 1e-4, "touches the margin");
  assert.ok(
    Math.abs(max.x + min.x) < 1e-4 || Math.abs(max.y + min.y) < 1e-4,
    "is centered"
  );
  assert.ok(min.z > -1 && max.z < 1, "is not clipped");
}

describe("PreviewFraming", () => {
  for (const [name, object] of [
    ["a flat map", kFlat],
    ["a cube", block([-8, -8, -8], [8, 8, 8])],
    ["a long strip away from the origin", block([100, 4, -30], [108, 5, 34])],
    ["a tower", kTower],
    ["scattered islands", group(
      block([-20, 0, -1], [-18, 1, 0]),
      block([0, 0, 0], [16, 9, 16]),
      block([-1, 0, 55], [3, 13, 61])
    )]
  ] as const) {
    test(`fits ${name} in a square and in its own shape`, () => {
      assertFits(framed(object, { aspect: 1 }));
      assertFits(framed(object));
    });
  }

  test("gives a flat map a wide shape and a tower a tall one, filling both axes", () => {
    const flat = framed(kFlat);

    assert.ok(flat.camera.aspect > 1.5);
    assert.ok(framed(kTower).camera.aspect < 0.5);
    assert.ok(flat.width > kSpan * 0.99);
    assert.ok(flat.height > kSpan * 0.99);
  });

  test("frames scattered pieces closer than their combined box", () => {
    const islands = group(
      block([-20, 0, -16], [-16, 2, -10]),
      block([40, 0, 50], [47, 2, 60])
    );
    const whole = block([-20, 0, -16], [47, 2, 60]);

    assert.ok(framed(whole, { aspect: 1, shown: islands }).span < kSpan * 0.9);
  });

  test("reads the bounds of nested meshes and of every instance of a batched mesh", () => {
    const parent = group(block([0, 0, 0], [2, 2, 2]));
    parent.position.set(100, 0, 0);
    parent.scale.setScalar(2);
    const batched = new THREE.BatchedMesh(2, 24, 36);
    const geometry = batched.addGeometry(new THREE.BoxGeometry(2, 2, 2));
    for (const x of [10, -10]) {
      batched.setMatrixAt(
        batched.addInstance(geometry),
        new THREE.Matrix4().makeTranslation(x, 0, 0)
      );
    }

    assertBounds(parent, [100, 0, 0], [104, 4, 4]);
    assertBounds(batched, [-11, -1, -1], [11, 1, 1]);
  });

  test("looks from the given direction, straight from above included", () => {
    for (const direction of [kDirection, new THREE.Vector3(0, 1, 0)]) {
      const view = framed(block([0, 0, 0], [8, 1, 8]), { aspect: 1, direction });

      assertFits(view);
      assert.ok(view.camera.getWorldDirection(new THREE.Vector3()).dot(direction) < -1 + 1e-6);
    }
  });

  test("frames a shape seen edge-on, with no height, in a square", () => {
    const edge = block([0, 0, 0], [8, 0, 0]);

    assert.equal(framed(edge, { direction: new THREE.Vector3(0, 0, 1) }).camera.aspect, 1);
  });

  test("refuses an object that shows nothing", () => {
    assert.throws(() => framed(new THREE.Group()), /shows nothing/);
  });
});
