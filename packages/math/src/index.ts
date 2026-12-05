export * as vec3 from "./vec3.ts";
export * as quat from "./quat.ts";
export * as mat4 from "./mat4.ts";
export * from "./scalar.ts";
export type {
  EulerLike,
  Mat4,
  Quat,
  QuaternionLike,
  Vec3,
  Vector3Like
} from "./types.ts";
export {
  Easing,
  EASING_BOUNDS,
  EASING_DIRECTIONS,
  EASING_TYPES,
  type EasingBound,
  type EasingBoundName
} from "./easing/Easing.ts";
export type {
  BackEasingJSON,
  CubicBezierEasingJSON,
  CurveEasingJSON,
  EasingCurveType,
  EasingDirection,
  EasingJSON,
  EasingNumberParameterName,
  EasingType,
  ElasticEasingJSON,
  LinearEasingJSON,
  PowerEasingJSON,
  StepsEasingJSON
} from "./easing/types.ts";
