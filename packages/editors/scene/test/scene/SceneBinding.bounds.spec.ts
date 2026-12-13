// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import { HighlightBoundingBox } from "@jolly-pixel/three";

// Import Internal Dependencies
import { createProbeBinding } from "../helpers/probeComponents.ts";

describe("SceneBinding bounds", () => {
  test("bounds the given actors, an empty one by its position", () => {
    const document = new SceneDocument();
    const emptyId = document.addActor({
      name: "Empty",
      transform: { position: { x: 4, y: 0, z: 0 } }
    });
    assert.ok(emptyId !== null);
    const boxId = document.addActor({ name: "Box" });
    assert.ok(boxId !== null);
    const { binding } = createProbeBinding(document);
    const actor = binding.actor(boxId);
    assert.ok(actor);
    actor.node.object3D.add(
      new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2))
    );

    const bounds = binding.worldBounds([emptyId, boxId, "missing"]);

    assert.deepEqual(bounds.min.toArray(), [-1, -1, -1]);
    assert.deepEqual(bounds.max.toArray(), [4, 1, 1]);
    assert.ok(binding.worldBounds(["missing"]).isEmpty());
  });

  test("measures an actor's own meshes in its unscaled local space, without its overlays", () => {
    const document = new SceneDocument();
    const crateId = document.addActor({
      name: "Crate",
      transform: {
        position: { x: 5, y: 0, z: 0 },
        scale: { x: 2, y: 2, z: 2 }
      }
    });
    assert.ok(crateId !== null);
    const lidId = document.addActor({ name: "Lid", parentId: crateId });
    assert.ok(lidId !== null);
    const emptyId = document.addActor({ name: "Empty" });
    assert.ok(emptyId !== null);
    const { binding } = createProbeBinding(document);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2));
    body.position.y = 0.5;
    const pivot = new THREE.Group();
    pivot.add(body);
    const actor = binding.actor(crateId);
    assert.ok(actor);
    const crate = actor.node.object3D;
    crate.add(pivot);
    crate.add(new THREE.LineSegments(new THREE.BoxGeometry(9, 9, 9)));
    const lid = binding.actor(lidId);
    assert.ok(lid);
    lid.node.object3D.add(
      new THREE.Mesh(new THREE.BoxGeometry(9, 9, 9))
    );
    const highlight = new HighlightBoundingBox({
      target: crate,
      fillOpacity: 0.5
    });
    highlight.scale.multiplyScalar(2);

    const bounds = binding.contentBounds(crateId);

    assert.ok(bounds);
    assert.deepEqual(
      [bounds.min, bounds.max].map(({ x, y, z }) => [x, y, z]),
      [[-1, 0, -1], [1, 1, 1]]
    );
    assert.strictEqual(binding.contentBounds(emptyId), null);
  });
});
