// Import Third-party Dependencies
import {
  Input,
  InputCombination,
  Axis,
  AxisMap,
  type InputDevicePreference,
  type InputCondition,
  type AxisSource
} from "@jolly-pixel/controls";

export * as Systems from "./systems/index.ts";
export { InstancePath } from "./systems/scene/file/InstancePath.ts";
export * from "./systems/scene/file/scriptModule.ts";
export type { SceneBackend } from "./systems/SceneBackend.ts";
export type { ComponentTypes } from "./components/ComponentTypes.ts";
export * from "./components/index.ts";
export * from "./actor/index.ts";
export * from "./motion/index.ts";
export * from "./utils/index.ts";
export * as Types from "./types.ts";
export type {
  EulerLike,
  Mat4,
  Quat,
  QuaternionLike,
  Vec3,
  Vector3Like
} from "@jolly-pixel/math";
export {
  Easing,
  EASING_TYPES,
  type EasingDirection,
  type EasingJSON,
  type EasingType
} from "@jolly-pixel/math";

export {
  Input,
  InputCombination,
  Axis,
  AxisMap
};

export type {
  InputDevicePreference,
  InputCondition,
  AxisSource
};
