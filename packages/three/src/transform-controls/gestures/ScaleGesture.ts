// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  type Axis,
  AXES
} from "../../common/math/axes.ts";
import {
  type SnapStep,
  resolveSnapStep,
  snapValue
} from "../../common/math/snap.ts";
import { PLANE_AXES } from "../handles/handleId.ts";
import {
  type GestureContext,
  axisDragPlane,
  facingDragPlane,
  frameAxis,
  viewDirection
} from "./GestureContext.ts";

// CONSTANTS
const kMinFactor = 1e-3;
const kStartEpsilon = 1e-6;
const kSnapEpsilon = 1e-6;

const kDirection = new THREE.Vector3();
const kHit = new THREE.Vector3();

type ScaleMeasure =
  | {
    kind: "ratio";
    direction: THREE.Vector3 | null;
    start: number;
  }
  | {
    kind: "offset";
    direction: THREE.Vector3;
    size: number;
  };

export interface ScaleGestureInit {
  plane: THREE.Plane;
  axes: readonly Axis[];
  origin: THREE.Vector3;
  startHit: THREE.Vector3;
  startScale: THREE.Vector3;
  measure: ScaleMeasure;
}

export class ScaleGesture {
  readonly mode = "scale";

  #plane: THREE.Plane;
  #axes: readonly Axis[];
  #origin: THREE.Vector3;
  #startHit: THREE.Vector3;
  #startScale: THREE.Vector3;
  #measure: ScaleMeasure;

  constructor(
    init: ScaleGestureInit
  ) {
    this.#plane = init.plane;
    this.#axes = init.axes;
    this.#origin = init.origin;
    this.#startHit = init.startHit;
    this.#startScale = init.startScale;
    this.#measure = init.measure;
  }

  static begin(
    context: GestureContext,
    startScale: THREE.Vector3,
    extent: THREE.Vector3 | null = null
  ): ScaleGesture | null {
    const { handle } = context;
    const plane = new THREE.Plane();
    let axes: readonly Axis[];
    let measureFrom: (startHit: THREE.Vector3) => ScaleMeasure | null;

    if (handle.kind === "axis") {
      const direction = frameAxis(context, handle.axis, new THREE.Vector3());
      if (!axisDragPlane(context, direction, plane)) {
        return null;
      }
      axes = [handle.axis];
      measureFrom = (startHit) => (extent === null ?
        ratioMeasure(context, startHit, direction) :
        extentMeasure(context, startHit, direction, extent[handle.axis]));
    }
    else if (handle.kind === "plane") {
      frameAxis(context, handle.normal, kDirection);
      if (!facingDragPlane(context, kDirection, plane)) {
        return null;
      }
      axes = PLANE_AXES[handle.normal];
      measureFrom = (startHit) => ratioMeasure(context, startHit, null);
    }
    else if (handle.kind === "center") {
      plane.setFromNormalAndCoplanarPoint(
        viewDirection(context, kDirection),
        context.origin
      );
      axes = AXES;
      measureFrom = () => growDirectionMeasure(context);
    }
    else {
      return null;
    }

    if (context.ray.intersectPlane(plane, kHit) === null) {
      return null;
    }

    const startHit = kHit.clone();
    const measure = measureFrom(startHit);
    if (measure === null) {
      return null;
    }

    return new ScaleGesture({
      plane,
      axes,
      origin: context.origin.clone(),
      startHit,
      startScale: startScale.clone(),
      measure
    });
  }

  update(
    ray: THREE.Ray,
    snap: SnapStep,
    target: THREE.Vector3,
    grid: THREE.Vector3 | null = null
  ): boolean {
    if (ray.intersectPlane(this.#plane, kHit) === null) {
      return false;
    }

    const factor = Math.max(this.#factorAt(kHit), kMinFactor);
    target.setScalar(1);
    for (const axis of this.#axes) {
      target[axis] = this.#snappedFactor(
        axis,
        factor,
        resolveSnapStep(snap, axis),
        grid?.[axis] ?? 0
      );
    }

    return true;
  }

  #factorAt(
    hit: THREE.Vector3
  ): number {
    const measure = this.#measure;
    if (measure.kind === "offset") {
      const travelled = hit.sub(this.#startHit).dot(measure.direction);

      return 1 + (travelled / measure.size);
    }

    hit.sub(this.#origin);

    return measure.direction === null
      ? hit.length() / measure.start
      : hit.dot(measure.direction) / measure.start;
  }

  #snappedFactor(
    axis: Axis,
    factor: number,
    step: number,
    offset: number
  ): number {
    const start = Math.abs(this.#startScale[axis]);
    if (step <= 0 || start === 0) {
      return factor;
    }

    const snapped = snapValue(start * factor, step, offset);
    if (snapped > kSnapEpsilon) {
      return snapped / start;
    }

    const smallest = THREE.MathUtils.euclideanModulo(offset, step);

    return (smallest > kSnapEpsilon ? smallest : step) / start;
  }
}

function ratioMeasure(
  context: GestureContext,
  startHit: THREE.Vector3,
  direction: THREE.Vector3 | null
): ScaleMeasure | null {
  kHit.subVectors(startHit, context.origin);
  const start = direction === null
    ? kHit.length()
    : kHit.dot(direction);
  if (Math.abs(start) < kStartEpsilon) {
    return null;
  }

  return {
    kind: "ratio",
    direction,
    start
  };
}

function extentMeasure(
  context: GestureContext,
  startHit: THREE.Vector3,
  direction: THREE.Vector3,
  extent: number
): ScaleMeasure | null {
  const reach = kHit.subVectors(startHit, context.origin).dot(direction);
  if (Math.abs(reach) < kStartEpsilon || extent < kStartEpsilon) {
    return null;
  }

  return {
    kind: "offset",
    direction: direction.clone().multiplyScalar(Math.sign(reach)),
    size: extent
  };
}

function growDirectionMeasure(
  context: GestureContext
): ScaleMeasure {
  return {
    kind: "offset",
    direction: new THREE.Vector3(1, 1, 0)
      .normalize()
      .applyQuaternion(context.cameraQuaternion),
    size: context.size
  };
}
