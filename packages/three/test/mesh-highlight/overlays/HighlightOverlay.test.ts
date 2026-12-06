// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  HighlightBoundingBox,
  isHighlightOverlay
} from "#src/index.ts";

describe("isHighlightOverlay", () => {
  test("is true for an overlay, never for its target", () => {
    const target = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry()));
    const box = new HighlightBoundingBox({ target });

    assert.equal(isHighlightOverlay(box), true);
    assert.equal(isHighlightOverlay(target), false);
  });
});
