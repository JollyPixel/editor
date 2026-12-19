// Import Internal Dependencies
import {
  TRANSFORM_MODE_ORDER,
  type TransformTarget
} from "#src/features/transform/index.ts";

export function buildTarget(): TransformTarget {
  return {
    modes: TRANSFORM_MODE_ORDER,
    snapField: "snap",
    writable: true,
    locks: () => false,
    end: () => undefined,
    commit: () => undefined
  };
}

export function animateTarget(): TransformTarget {
  return {
    ...buildTarget(),
    modes: ["pos", "angle", "scale"],
    snapField: "snapAnimate"
  };
}
