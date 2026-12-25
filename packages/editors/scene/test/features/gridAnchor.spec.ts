// Import Node.js Dependencies
import { test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { gridAnchor } from "#src/features/viewport/gridAnchor.ts";
import {
  assertClose,
  at
} from "../helpers/levels.ts";

test("gridAnchor sits on a grid node beside the actor, or on the actor without snapping", () => {
  for (const [turn, step, position, origin] of [
    [0, 1, at(1, 0, 3), at(-0.5, 0, -0.5)],
    [Math.PI / 2, 1, at(1, 0, 3), at(0.5, 0, -0.5)],
    [0, null, at(0.5, 0, 2.5), at(0)]
  ] as const) {
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0));

    const anchor = gridAnchor(new THREE.Vector3(0.5, 0, 2.5), quaternion, step, {
      position: new THREE.Vector3(),
      origin: new THREE.Vector3()
    });

    assertClose(anchor.position, position);
    assertClose(anchor.origin, origin);
  }
});
