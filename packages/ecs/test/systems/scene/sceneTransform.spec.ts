// Import Node.js Dependencies
import { test } from "node:test";

// Import Internal Dependencies
import {
  composeSceneTransform,
  localSceneTransform,
  writeSceneTransform
} from "../../../src/systems/scene/file/index.ts";
import { Transform } from "../../../src/actor/transform/Transform.ts";
import { assertClose } from "../../helpers/assertClose.ts";

test("scene transforms read back in degrees, written to a transform or composed as a matrix", () => {
  const file = {
    position: { x: 1, y: -2, z: 3 },
    rotation: { x: 10, y: 45, z: -30 },
    scale: { x: 2, y: 1, z: 0.5 }
  };
  const written = new Transform();
  writeSceneTransform(written, file);
  const matrix = composeSceneTransform(file);
  assertClose(written.global.matrix, { ...matrix });
  const decomposed = new Transform();
  decomposed.global.matrix = matrix;
  for (const transform of [written, decomposed]) {
    const { position, rotation, scale } = localSceneTransform(transform);
    assertClose(position, file.position);
    assertClose(rotation, file.rotation);
    assertClose(scale, file.scale);
  }
});
