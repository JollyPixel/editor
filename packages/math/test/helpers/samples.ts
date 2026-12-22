// Import Third-party Dependencies
import {
  Matrix4,
  Quaternion,
  Vector3
} from "three";

// Import Internal Dependencies
import type {
  Mat4,
  Quat,
  Vec3
} from "#src/index.ts";

// CONSTANTS
const kSampleCount = 64;

export interface Sample {
  vectors: [Vec3, Vec3, Vec3];
  quaternions: [Quat, Quat];
  matrices: [Mat4, Mat4];
  alpha: number;
}

export function* samples(): IterableIterator<Sample> {
  let state = 0x9e3779b9;
  function next(): number {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;

    return state / 4_294_967_296;
  }
  function vector(): Vec3 {
    return new Vector3().fromArray([next(), next(), next()])
      .multiplyScalar(20)
      .subScalar(10)
      .toArray();
  }
  function quaternion(): Quat {
    return new Quaternion(next() - 0.5, next() - 0.5, next() - 0.5, next() - 0.5)
      .normalize()
      .toArray();
  }
  function matrix(): Mat4 {
    return new Matrix4()
      .fromArray(Array.from({ length: 16 }, () => (next() * 8) - 4))
      .toArray();
  }

  for (let index = 0; index < kSampleCount; index++) {
    yield {
      vectors: [vector(), vector(), vector()],
      quaternions: [quaternion(), quaternion()],
      matrices: [matrix(), matrix()],
      alpha: next()
    };
  }
}
