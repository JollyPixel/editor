// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PeerFrustum,
  PeerFrustumLabel,
  type PeerFrustumDefaults
} from "#src/index.ts";
import { spriteContext } from "../fixtures/canvas.ts";
import { watchDisposal } from "../fixtures/disposal.ts";
import {
  colorStrokes,
  lineSegments,
  strokeColor,
  strokes
} from "../fixtures/lines.ts";

function overrideDefaults(
  t: TestContext,
  patch: Partial<PeerFrustumDefaults>
): void {
  const original = { ...PeerFrustum.Defaults };
  Object.assign(PeerFrustum.Defaults, patch);
  t.after(() => {
    Object.assign(PeerFrustum.Defaults, original);
  });
}

describe("constructor", () => {
  test("throws when near is not between 0 and depth", () => {
    for (const near of [0, 1.5]) {
      assert.throws(
        () => new PeerFrustum({ near, depth: 1.5 }),
        /"near"/
      );
    }
  });

  test("builds near/far rectangles + connecting body, and the apex tip on request", () => {
    assert.strictEqual(lineSegments(new PeerFrustum()).length, 12);
    assert.strictEqual(lineSegments(new PeerFrustum({ showApex: true })).length, 16);
  });

  test("near-plane corners are a scaled-down copy of the far-plane corners", () => {
    const fov = 60;
    const aspect = 1;
    const depth = 2;
    const near = 0.4;
    const frustum = new PeerFrustum({
      fov,
      aspect,
      depth,
      near
    });

    const segments = lineSegments(frustum);
    const nearTopLeft = segments[0].start;
    const farTopLeft = segments[4].start;
    const ratio = near / depth;

    assert.ok(
      nearTopLeft.distanceTo(
        farTopLeft.clone().multiplyScalar(ratio)
      ) < 1e-6
    );
  });

  test("default near is 20% of depth", () => {
    const depth = 3;
    const frustum = new PeerFrustum({ depth });
    const nearTopLeftZ = lineSegments(frustum)[0].start.z;

    assert.ok(Math.abs(nearTopLeftZ - -(depth * 0.2)) < 1e-6);
  });

  test("creates a nameplate label when a name is provided, added as a child", () => {
    const frustum = new PeerFrustum({ displayName: "Alice" });

    assert.ok(frustum.label instanceof PeerFrustumLabel);
    assert.strictEqual(frustum.label.parent, frustum);
  });
});

describe("color", () => {
  test("redraws the wireframe in the new color", () => {
    const frustum = new PeerFrustum({ color: "#000000" });
    frustum.color = "#ff0000";

    assert.strictEqual(strokeColor(frustum), "ff0000");
  });

  test("forwards the new color to the existing label", () => {
    const frustum = new PeerFrustum({ displayName: "Bob" });

    frustum.color = "#00ff00";

    assert.strictEqual(frustum.label?.color, "#00ff00");
  });

  test("passes a color set before the label exists to the lazy label", () => {
    const frustum = new PeerFrustum();
    frustum.color = "#ff0000";

    frustum.displayName = "Alice";

    assert.strictEqual(frustum.label?.color, "#ff0000");
  });
});

describe("opacity", () => {
  test("clamps to 0..1", () => {
    const frustum = new PeerFrustum();

    frustum.opacity = 2;
    assert.strictEqual(frustum.opacity, 1);

    frustum.opacity = -1;
    assert.strictEqual(frustum.opacity, 0);
  });

  test("turns the wireframe transparent below 1 and opaque again at 1", () => {
    const frustum = new PeerFrustum();

    frustum.opacity = 0.5;
    assert.ok(colorStrokes(frustum).every(
      ({ material }) => material.transparent && material.opacity === 0.5
    ));

    frustum.opacity = 1;
    assert.ok(colorStrokes(frustum).every(
      ({ material }) => !material.transparent && material.opacity === 1
    ));
  });

  test("passes the opacity to a label created later", () => {
    const frustum = new PeerFrustum();
    frustum.opacity = 0.5;

    frustum.displayName = "Alice";

    assert.strictEqual(frustum.label?.opacity, 0.5);
  });
});

describe("displayName", () => {
  test("creates a label lazily, then updates it instead of replacing it", () => {
    const frustum = new PeerFrustum();
    assert.equal(frustum.label, null);

    frustum.displayName = "Carol";
    const label: unknown = frustum.label;
    assert.ok(label instanceof PeerFrustumLabel);
    assert.strictEqual(label.parent, frustum);

    frustum.displayName = "Erin";
    assert.strictEqual(frustum.label, label);
    assert.strictEqual(frustum.displayName, "Erin");
    assert.strictEqual(
      frustum.children.filter((child) => child instanceof PeerFrustumLabel).length,
      1
    );
  });
});

describe("showNameBox", () => {
  test("applies the retained value when a label is created later", () => {
    const frustum = new PeerFrustum();
    frustum.showNameBox = true;

    frustum.displayName = "Alice";

    const { label } = frustum;
    assert.ok(label instanceof PeerFrustumLabel);
    assert.strictEqual(spriteContext(label).roundRectCallCount, 1);
  });
});

describe("PeerFrustum.Defaults", () => {
  test("a mutated PeerFrustum.Defaults value applies unless an option overrides it", (t) => {
    overrideDefaults(t, { color: "#ff00ff" });

    assert.strictEqual(strokeColor(new PeerFrustum()), "ff00ff");
    assert.strictEqual(strokeColor(new PeerFrustum({ color: "#00ff00" })), "00ff00");
  });

  test("mutating PeerFrustum.Defaults does not affect already-constructed instances", (t) => {
    const frustum = new PeerFrustum();
    overrideDefaults(t, { color: "#ff00ff" });

    assert.strictEqual(strokeColor(frustum), "43aa8b");
  });

  test("PeerFrustum.Defaults.nearRatio drives the derived near when near is omitted", (t) => {
    overrideDefaults(t, { nearRatio: 0.5 });
    const depth = 3;
    const frustum = new PeerFrustum({ depth });
    const nearTopLeftZ = lineSegments(frustum)[0].start.z;

    assert.ok(Math.abs(nearTopLeftZ - -(depth * 0.5)) < 1e-6);
  });
});

describe("dispose", () => {
  test("disposes the shared geometry once, every line material and the label's texture/material", () => {
    const frustum = new PeerFrustum({ displayName: "Frank" });
    const { label } = frustum;
    assert.ok(label instanceof PeerFrustumLabel);
    const lines = strokes(frustum);
    const geometry = watchDisposal(lines[0].geometry);
    const materials = watchDisposal(...lines.map((line) => line.material));
    const labelDisposals = watchDisposal(
      label.material.map ?? undefined,
      label.material
    );

    frustum.dispose();

    assert.deepEqual(geometry, [1]);
    assert.ok(materials.every((count) => count === 1));
    assert.deepEqual(labelDisposals, [1, 1]);
  });

  test("disposes geometry and materials without a label", () => {
    const frustum = new PeerFrustum();
    const lines = strokes(frustum);
    const geometry = watchDisposal(lines[0].geometry);
    const materials = watchDisposal(...lines.map((line) => line.material));

    frustum.dispose();

    assert.deepEqual(geometry, [1]);
    assert.ok(materials.every((count) => count === 1));
  });
});
