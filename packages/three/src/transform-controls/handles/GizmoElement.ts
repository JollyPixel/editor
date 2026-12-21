// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { Axis } from "../../common/math/axes.ts";
import type { TransformMode } from "../types.ts";
import type { GizmoPart } from "./GizmoPart.ts";

export interface GizmoView {
  eye: THREE.Vector3;
  cameraQuaternion: THREE.Quaternion;
  hideAligned: boolean;
  flip: boolean;
}

export interface GizmoElementOptions {
  modes: readonly TransformMode[];
  axes: readonly Axis[];
  parts: readonly GizmoPart[];
}

export class GizmoElement extends THREE.Object3D {
  readonly modes: readonly TransformMode[];
  readonly axes: readonly Axis[];
  readonly parts: readonly GizmoPart[];

  constructor(
    options: GizmoElementOptions
  ) {
    super();

    this.modes = options.modes;
    this.axes = options.axes;
    this.parts = options.parts;
  }

  fade(
    scale: number
  ): void {
    for (const part of this.parts) {
      part.fade(scale);
    }
  }

  face(
    _view: GizmoView
  ): boolean {
    return true;
  }
}
