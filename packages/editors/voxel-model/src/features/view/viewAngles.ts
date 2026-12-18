// Import Third-party Dependencies
import type { Vector3Like } from "three";
import type { IconName } from "@jolly-pixel/ui";

// Import Internal Dependencies
import "./viewAngleIcons.ts";

export interface ViewAngleOption {
  label: string;
  icon: IconName;
  yaw: number;
  pitch: number;
}

export type ViewAngle = keyof typeof VIEW_ANGLES;

// CONSTANTS
const kPolarPitch = (Math.PI / 2) - 0.015;

export const VIEW_ANGLES = Object.freeze({
  front: {
    label: "Front",
    icon: "view-angle-front",
    yaw: 0,
    pitch: 0
  },
  back: {
    label: "Back",
    icon: "view-angle-back",
    yaw: Math.PI,
    pitch: 0
  },
  left: {
    label: "Left",
    icon: "view-angle-left",
    yaw: -Math.PI / 2,
    pitch: 0
  },
  right: {
    label: "Right",
    icon: "view-angle-right",
    yaw: Math.PI / 2,
    pitch: 0
  },
  top: {
    label: "Top",
    icon: "view-angle-top",
    yaw: 0,
    pitch: -kPolarPitch
  },
  bottom: {
    label: "Bottom",
    icon: "view-angle-bottom",
    yaw: 0,
    pitch: kPolarPitch
  },
  threeQuarter: {
    label: "3/4 view",
    icon: "view-angle-three-quarter",
    yaw: Math.PI / 4,
    pitch: -Math.atan(Math.SQRT1_2)
  }
} satisfies Record<string, ViewAngleOption>);

export const VIEW_ANGLE_NAMES = Object.freeze(Object.keys(VIEW_ANGLES) as ViewAngle[]);

export function lookDirection(
  angle: ViewAngle
): Vector3Like {
  const { yaw, pitch } = VIEW_ANGLES[angle];
  const horizontal = Math.cos(pitch);

  return {
    x: -Math.sin(yaw) * horizontal,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * horizontal
  };
}
