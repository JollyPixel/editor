// Import Third-party Dependencies
import type {
  CameraData,
  CameraProjectionMode
} from "@jolly-pixel/backend.three";
import {
  FormRows,
  type FormRow,
  type SceneComponentKind
} from "@jolly-pixel/asset.scene/contract";
import { CAMERA_DEFINITION } from "@jolly-pixel/asset.scene/runtime";

// Import Internal Dependencies
import {
  SIZE_RANGE,
  choiceOptions
} from "./rows.ts";

// CONSTANTS
const kProjectionLabels: Readonly<Record<CameraProjectionMode, string>> = {
  perspective: "Perspective",
  orthographic: "Orthographic"
};
const kProjectionModes = choiceOptions(kProjectionLabels);
const kCamera = new FormRows<CameraData>();

export const CAMERA_KIND: SceneComponentKind<CameraData> = {
  definition: CAMERA_DEFINITION,
  label: "Camera",
  category: "camera",
  icon: "actor-camera",
  form(
    data: CameraData
  ): FormRow<CameraData>[] {
    return [
      kCamera.choice(["projectionMode"], "Projection", kProjectionModes),
      data.projectionMode === "orthographic" ?
        kCamera.number(["orthographicScale"], "Scale", SIZE_RANGE) :
        kCamera.number(["fov"], "Field of view", { min: 1, max: 179, step: 1 }),
      kCamera.number(["near"], "Near", { min: 0, step: 0.01 }),
      kCamera.number(["far"], "Far", SIZE_RANGE),
      kCamera.number(["depth"], "Depth", { step: 1 }),
      kCamera.layers(["cullingMask"], "Culling mask"),
      kCamera.boolean(["overlay"], "Overlay")
    ];
  },
  describe: (data) => {
    return { label: `${kProjectionLabels[data.projectionMode]} camera` };
  }
};
