// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  type Axis,
  AXIS_DIRECTION
} from "../../common/math/axes.ts";
import type { ResolvedRings } from "../appearance.ts";
import { createRingGeometry } from "./geometry.ts";
import type { GizmoView } from "./GizmoElement.ts";
import {
  GizmoHandle,
  type GizmoHandleStyle
} from "./GizmoHandle.ts";

// CONSTANTS
const kBaseInverse = new THREE.Quaternion();
const kLocalPoint = new THREE.Vector3();

export interface RingHandleOptions {
  axis: Axis;
  rings: ResolvedRings;
  pickerTube: number;
  color: THREE.ColorRepresentation;
  style: GizmoHandleStyle;
}

export class RingHandle extends GizmoHandle {
  #clipEye: THREE.Vector3 | null;

  constructor(
    options: RingHandleOptions
  ) {
    const {
      axis,
      rings,
      pickerTube,
      color,
      style
    } = options;
    const clipEye = rings.frontOnly ? new THREE.Vector3(0, 0, 1) : null;

    super({
      modes: ["rotate"],
      id: {
        kind: "axis",
        axis,
        direction: 1
      },
      geometry: createRingGeometry(rings.radius, rings.tube, rings),
      pickerGeometry: createRingGeometry(rings.radius, pickerTube, rings),
      color,
      clipEye,
      style
    });

    this.#clipEye = clipEye;
    this.quaternion.setFromUnitVectors(
      AXIS_DIRECTION.z,
      AXIS_DIRECTION[axis]
    );
  }

  override accepts(
    worldPoint: THREE.Vector3
  ): boolean {
    if (this.#clipEye === null) {
      return true;
    }

    return this
      .worldToLocal(kLocalPoint.copy(worldPoint))
      .dot(this.#clipEye) >= 0;
  }

  override face(
    view: GizmoView
  ): boolean {
    this.#clipEye
      ?.copy(view.eye)
      .applyQuaternion(kBaseInverse.copy(this.quaternion).invert());

    return true;
  }
}
