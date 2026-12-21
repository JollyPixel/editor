// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { HighlightBoundingBox } from "#src/index.ts";
import { watchDisposal } from "../../fixtures/disposal.ts";

function createGroupOfTwoBoxes(): THREE.Group {
  const group = new THREE.Group();

  const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  first.position.set(0, 0, 0);

  const second = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  second.position.set(2, 0, 0);

  group.add(first, second);

  return group;
}

function assertVectorCloseTo(
  actual: THREE.Vector3,
  expected: THREE.Vector3,
  epsilon = 1e-9
): void {
  assert.ok(Math.abs(actual.x - expected.x) < epsilon, `x: ${actual.x} !~ ${expected.x}`);
  assert.ok(Math.abs(actual.y - expected.y) < epsilon, `y: ${actual.y} !~ ${expected.y}`);
  assert.ok(Math.abs(actual.z - expected.z) < epsilon, `z: ${actual.z} !~ ${expected.z}`);
}

describe("constructor", () => {
  test("covers the union bounding box in the target's local space, slightly enlarged", () => {
    const box = new HighlightBoundingBox({ target: createGroupOfTwoBoxes() });

    assertVectorCloseTo(box.position, new THREE.Vector3(1, 0, 0));
    assertVectorCloseTo(box.scale, new THREE.Vector3(3, 1, 1).multiplyScalar(1.01), 1e-6);
  });

  test("is unaffected by the target's own rotation - computed in local space", () => {
    const target = createGroupOfTwoBoxes();
    target.rotation.set(0, Math.PI / 3, 0);
    target.updateMatrixWorld(true);

    const box = new HighlightBoundingBox({ target });

    assertVectorCloseTo(box.position, new THREE.Vector3(1, 0, 0));
  });

  test("hides itself when the target has no mesh descendants", () => {
    const target = new THREE.Group();
    const box = new HighlightBoundingBox({ target });

    assert.strictEqual(box.visible, false);
  });

  test("defaults to opaque white, depth-tested with a low render order", () => {
    const box = new HighlightBoundingBox({ target: createGroupOfTwoBoxes() });

    assert.strictEqual(`#${box.material.color.getHexString()}`, "#ffffff");
    assert.strictEqual(box.material.opacity, 1);
    assert.strictEqual(box.material.transparent, false);
    assert.strictEqual(box.material.depthTest, true);
    assert.strictEqual(box.material.depthWrite, true);
    assert.strictEqual(box.renderOrder, 1);
  });

  test("applies the given color, opacity and xray", () => {
    const box = new HighlightBoundingBox({
      target: createGroupOfTwoBoxes(),
      color: "#ff0000",
      opacity: 0.4,
      xray: true
    });

    assert.strictEqual(`#${box.material.color.getHexString()}`, "#ff0000");
    assert.strictEqual(box.material.opacity, 0.4);
    assert.strictEqual(box.material.transparent, true);
    assert.strictEqual(box.material.depthTest, false);
    assert.strictEqual(box.material.depthWrite, false);
    assert.ok(box.renderOrder > 1);
  });
});

describe("fillOpacity", () => {
  test("builds a fill mesh in the wireframe's color that never writes depth", () => {
    const box = new HighlightBoundingBox(
      { target: createGroupOfTwoBoxes(), color: "#ff00ff", fillOpacity: 0.3 }
    );

    assert.strictEqual(box.children.length, 1);
    const fill = box.children[0] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
    assert.strictEqual(`#${fill.material.color.getHexString()}`, "#ff00ff");
    assert.strictEqual(fill.material.opacity, 0.3);
    assert.strictEqual(fill.material.transparent, true);
    assert.strictEqual(fill.material.depthWrite, false);

    box.xray = true;
    assert.strictEqual(fill.material.depthWrite, false);

    box.fillOpacity = 0.6;
    assert.strictEqual(fill.material.opacity, 0.6);
  });
});

describe("fillOpacity setter", () => {
  test("builds a fill mesh on demand, matching the wireframe's current color and x-ray state", () => {
    const box = new HighlightBoundingBox({ target: createGroupOfTwoBoxes(), color: "#ff00ff", xray: true });
    assert.strictEqual(box.children.length, 0, "starts with no fill mesh - built with fillOpacity: 0");

    box.fillOpacity = 0.5;

    assert.strictEqual(box.children.length, 1);
    const fill = box.children[0] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
    assert.strictEqual(fill.material.opacity, 0.5);
    assert.strictEqual(`#${fill.material.color.getHexString()}`, "#ff00ff");
    assert.strictEqual(fill.material.depthTest, false, "matches the wireframe's own x-ray state");
  });

  test("remains a no-op for a non-positive opacity on a box with no fill mesh yet", () => {
    const box = new HighlightBoundingBox({ target: createGroupOfTwoBoxes() });

    box.fillOpacity = 0;

    assert.strictEqual(box.children.length, 0);
  });
});

describe("update", () => {
  test("recomputes the box after a new child is added", () => {
    const target = createGroupOfTwoBoxes();
    const box = new HighlightBoundingBox({ target });

    const third = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    third.position.set(4, 0, 0);
    target.add(third);
    box.update();

    assertVectorCloseTo(box.position, new THREE.Vector3(2, 0, 0));
  });

  test("follows positions edited in place once marked for upload", () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const target = new THREE.Group().add(mesh);
    const box = new HighlightBoundingBox({ target });

    const position = mesh.geometry.getAttribute("position");
    for (let index = 0; index < position.count; index++) {
      position.setX(index, position.getX(index) * 3);
    }
    position.needsUpdate = true;
    box.update();

    assertVectorCloseTo(box.scale, new THREE.Vector3(3, 1, 1).multiplyScalar(1.01), 1e-6);
  });

  test("keeps its size across updates when it draws a fill", () => {
    const box = new HighlightBoundingBox({ target: createGroupOfTwoBoxes(), fillOpacity: 0.3 });

    box.update();
    box.update();

    assertVectorCloseTo(box.scale, new THREE.Vector3(3, 1, 1).multiplyScalar(1.01), 1e-6);
  });
});

describe("color", () => {
  test("updates the wireframe and the fill mesh", () => {
    const box = new HighlightBoundingBox(
      { target: createGroupOfTwoBoxes(), color: "#000000", fillOpacity: 0.3 }
    );
    box.color = "#00ff00";

    const fill = box.children[0] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
    assert.strictEqual(`#${box.material.color.getHexString()}`, "#00ff00");
    assert.strictEqual(`#${fill.material.color.getHexString()}`, "#00ff00");
  });
});

describe("opacity", () => {
  test("updates opacity and toggles transparent accordingly", () => {
    const box = new HighlightBoundingBox({ target: createGroupOfTwoBoxes() });

    box.opacity = 0.5;
    assert.strictEqual(box.material.opacity, 0.5);
    assert.strictEqual(box.material.transparent, true);

    box.opacity = 1;
    assert.strictEqual(box.material.opacity, 1);
    assert.strictEqual(box.material.transparent, false);
  });
});

describe("xray", () => {
  test("toggles depth test/write and render order, on the fill mesh too", () => {
    const box = new HighlightBoundingBox({ target: createGroupOfTwoBoxes(), fillOpacity: 0.3 });
    const fill = box.children[0] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;

    box.xray = true;
    assert.strictEqual(box.material.depthTest, false);
    assert.strictEqual(box.material.depthWrite, false);
    assert.ok(box.renderOrder > 1);
    assert.strictEqual(fill.material.depthTest, false);
    assert.ok(fill.renderOrder > 1);

    box.xray = false;
    assert.strictEqual(box.material.depthTest, true);
    assert.strictEqual(box.material.depthWrite, true);
    assert.strictEqual(box.renderOrder, 1);
  });
});

describe("dispose", () => {
  test("removes itself from the target and disposes its own and the fill mesh's resources", () => {
    const target = createGroupOfTwoBoxes();
    const box = new HighlightBoundingBox({ target, fillOpacity: 0.3 });
    const fill = box.children[0] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
    const counts = watchDisposal(box.geometry, box.material, fill.geometry, fill.material);

    box.dispose();

    assert.strictEqual(target.children.length, 2);
    assert.deepStrictEqual(counts, [1, 1, 1, 1]);
  });
});
