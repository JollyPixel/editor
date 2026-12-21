// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  AreaBox,
  AreaBoxEdges,
  AreaBoxFill,
  AreaBoxLabel
} from "#src/index.ts";
import { watchDisposal } from "../../fixtures/disposal.ts";

describe("constructor", () => {
  test("anchors the position on the min corner and centers the fill", () => {
    const area = new AreaBox({
      size: { x: 4, y: 1, z: 2 },
      position: { x: 3, y: 0, z: -5 }
    });

    assert.deepEqual(area.position.toArray(), [3, 0, -5]);
    assert.deepEqual(area.fill.scale.toArray(), [4, 1, 2]);
    assert.deepEqual(area.fill.position.toArray(), [2, 0.5, 1]);
  });

  test("defaults to an unnamed unit cube with edges at the origin", () => {
    const area = new AreaBox();

    assert.deepEqual(area.size.toArray(), [1, 1, 1]);
    assert.deepEqual(area.position.toArray(), [0, 0, 0]);
    assert.ok(area.fill instanceof AreaBoxFill);
    assert.ok(area.edges instanceof AreaBoxEdges);
    assert.equal(area.label, null);
  });

  test("skips the edges and adds an untinted nameplate on request", () => {
    const area = new AreaBox({
      size: { x: 4, y: 2, z: 2 },
      color: "#8ecf72",
      edges: { show: false },
      displayName: "Spawn"
    });

    assert.equal(area.edges, null);
    assert.ok(area.label instanceof AreaBoxLabel);
    assert.deepEqual(area.label.position.toArray(), [2, 2.4, 1]);
    assert.equal(new THREE.Color(area.label.color).getHexString(), "ffffff");
  });
});

describe("size", () => {
  test("returns a copy, so mutating it cannot bypass the layout", () => {
    const area = new AreaBox({ size: { x: 2, y: 2, z: 2 } });

    area.size.set(9, 9, 9);

    assert.deepEqual(area.size.toArray(), [2, 2, 2]);
    assert.deepEqual(area.fill.scale.toArray(), [2, 2, 2]);
  });

  test("resizes the fill, the edges and the label together, not its own scale", () => {
    const area = new AreaBox({ displayName: "Zone" });

    area.size = { x: 6, y: 3, z: 4 };

    assert.deepEqual(area.fill.scale.toArray(), [6, 3, 4]);
    assert.deepEqual(area.fill.position.toArray(), [3, 1.5, 2]);
    assert.ok(area.edges);
    assert.ok(area.edges.geometry.boundingBox);
    assert.deepEqual(area.edges.geometry.boundingBox.max.toArray(), [6, 3, 4]);
    assert.ok(area.label);
    assert.deepEqual(area.label.position.toArray(), [3, 3.4, 2]);
    assert.deepEqual(area.scale.toArray(), [1, 1, 1]);
  });

  test("never collapses an axis to zero", () => {
    const area = new AreaBox();

    area.size = { x: 0, y: -3, z: 2 };

    assert.ok(area.size.x > 0);
    assert.ok(area.size.y > 0);
  });
});

describe("color", () => {
  test("repaints the fill and the edges", () => {
    const area = new AreaBox({ color: "#112233" });

    area.color = "#445566";

    assert.equal(area.fill.color.getHexString(), "445566");
    assert.equal(area.edges?.color.getHexString(), "445566");
  });
});

describe("displayName", () => {
  test("adds the nameplate above the box on the first name, then renames it", () => {
    const area = new AreaBox({ size: { x: 4, y: 2, z: 2 } });
    assert.equal(area.displayName, undefined);

    area.displayName = "Spawn";
    const { label } = area;
    area.displayName = "Exit";

    assert.ok(label);
    assert.equal(area.label, label);
    assert.equal(label.displayName, "Exit");
    assert.deepEqual(label.position.toArray(), [2, 2.4, 1]);
  });
});

describe("unchanged values", () => {
  test("neither upload the edges nor redraw the nameplate again", (t) => {
    const area = new AreaBox({
      size: { x: 2, y: 2, z: 2 },
      displayName: "Zone"
    });
    assert.ok(area.label);
    const resize = t.mock.method(area.fill, "resize");
    const { version } = area.label.material.map ?? { version: -1 };

    area.size = { x: 2, y: 2, z: 2 };
    area.displayName = "Zone";

    assert.equal(resize.mock.callCount(), 0);
    assert.equal(area.label.material.map?.version, version);
  });
});

describe("box3", () => {
  test("round-trips its parent-space bounds from the min corner", () => {
    const area = new AreaBox();
    const box = new THREE.Box3(
      new THREE.Vector3(-2, 1, 4),
      new THREE.Vector3(2, 3, 10)
    );

    area.fromBox3(box);

    assert.deepEqual(area.position.toArray(), [-2, 1, 4]);
    assert.deepEqual(area.size.toArray(), [4, 2, 6]);
    assert.deepEqual(area.toBox3().min.toArray(), [-2, 1, 4]);
    assert.deepEqual(area.toBox3().max.toArray(), [2, 3, 10]);
  });
});

describe("state", () => {
  test("raises the fill and edge opacity with the emphasis level, then returns to idle", () => {
    const area = new AreaBox({ opacity: 0.25, edges: { opacity: 0.5 } });

    area.state = "hovered";
    const hovered = area.fill.material.opacity;
    area.state = "active";

    assert.equal(area.state, "active");
    assert.ok(hovered > 0.25);
    assert.ok(area.fill.material.opacity > hovered);
    assert.ok(area.edges);
    assert.ok(area.edges.material.opacity > 0.5);

    area.state = "idle";

    assert.equal(area.fill.material.opacity, 0.25);
  });
});

describe("dispose", () => {
  test("releases its own resources once and leaves foreign children alone", () => {
    const area = new AreaBox({ displayName: "Zone" });
    const foreign = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial()
    );
    area.add(foreign);
    const disposals = watchDisposal(area.fill.geometry, foreign.geometry);

    area.dispose();
    area.dispose();
    area.fill.dispose();

    assert.deepEqual(disposals, [1, 0]);
  });
});

describe("render order", () => {
  test("draws the fill and edges above a transparent ground grid", () => {
    const area = new AreaBox();

    assert.ok(area.fill.renderOrder > 0);
    assert.ok(area.edges);
    assert.ok(area.edges.renderOrder > area.fill.renderOrder);
  });
});

describe("color", () => {
  test("repaints the fill and the edges without reallocating them", () => {
    const area = new AreaBox({ color: "#8ecf72" });
    const { geometry, material } = area.fill;
    assert.ok(area.edges);
    const edgeMaterial = area.edges.material;

    area.color = "#ff0000";

    assert.equal(area.color.getHexString(), "ff0000");
    assert.ok(area.edges);
    assert.equal(area.edges.color.getHexString(), "ff0000");
    assert.equal(area.fill.geometry, geometry);
    assert.equal(area.fill.material, material);
    assert.equal(area.edges.material, edgeMaterial);
  });

  test("keeps the emphasis of the current state", () => {
    const area = new AreaBox({ color: "#8ecf72" });
    area.state = "active";

    area.color = "#ff0000";

    const reference = new AreaBox({ color: "#ff0000" });
    reference.state = "active";

    assert.equal(
      area.fill.material.opacity,
      reference.fill.material.opacity
    );
    assert.equal(
      area.fill.material.color.getHexString(),
      reference.fill.material.color.getHexString()
    );
  });
});
