// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { ResolvedOutline } from "../appearance.ts";
import type {
  TransformHandle,
  TransformMode
} from "../types.ts";
import {
  handleAxes,
  handleKey
} from "./handleId.ts";
import { GizmoElement } from "./GizmoElement.ts";
import { GizmoPart } from "./GizmoPart.ts";
import { createOutlineGeometry } from "./outline.ts";

// CONSTANTS
const kVisualLayer = 1;
const kMaxDepthRank = 0.9;
const kOutlineClipMargin = 0.03;

export type GizmoHandleState = "idle" | "hovered" | "active";

export interface GizmoHandleStyle {
  hoverColor: THREE.ColorRepresentation;
  activeColor: THREE.ColorRepresentation;
  outline: false | ResolvedOutline;
}

export interface GizmoHandleOptions {
  modes: readonly TransformMode[];
  id: TransformHandle;
  geometry: THREE.BufferGeometry;
  pickerGeometry: THREE.BufferGeometry | null;
  color: THREE.ColorRepresentation;
  style: GizmoHandleStyle;
  opacity?: number;
  layer?: number;
  side?: THREE.Side;
  clipEye?: THREE.Vector3 | null;
}

type PickerMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

export class GizmoHandle extends GizmoElement {
  override readonly type: string = "TransformHandle";

  readonly handleId: TransformHandle;
  readonly picker: PickerMesh | null;
  readonly visual: GizmoPart;
  readonly outline: GizmoPart | null;

  #visualOrder: number;
  #color: THREE.Color;
  #hoverColor: THREE.Color;
  #activeColor: THREE.Color;
  #state: GizmoHandleState = "idle";
  #disposed = false;

  constructor(
    options: GizmoHandleOptions
  ) {
    const {
      modes,
      id,
      geometry,
      pickerGeometry,
      color,
      style,
      opacity = 1,
      layer = 0,
      side = THREE.FrontSide,
      clipEye = null
    } = options;

    const visualOrder = layer + kVisualLayer;
    const visual = new GizmoPart({
      geometry,
      color,
      opacity,
      order: visualOrder,
      side,
      clip: clipEye === null ? null : {
        eye: clipEye,
        margin: 0
      }
    });
    const outline = style.outline === false
      ? null
      : new GizmoPart({
        geometry: createOutlineGeometry(geometry, style.outline.width),
        color: style.outline.color,
        opacity: style.outline.opacity,
        order: layer,
        side: THREE.BackSide,
        clip: clipEye === null ? null : {
          eye: clipEye,
          margin: kOutlineClipMargin
        }
      });

    super({
      modes,
      axes: handleAxes(id),
      parts: outline === null ? [visual] : [outline, visual]
    });

    this.handleId = id;
    this.visual = visual;
    this.outline = outline;
    this.#visualOrder = visualOrder;
    this.name = modes.length === 1
      ? `transform-handle-${modes[0]}-${handleKey(id)}`
      : `transform-handle-${handleKey(id)}`;
    this.#color = new THREE.Color(color);
    this.#hoverColor = new THREE.Color(style.hoverColor);
    this.#activeColor = new THREE.Color(style.activeColor);

    this.picker = pickerGeometry === null
      ? null
      : new THREE.Mesh(
        pickerGeometry,
        new THREE.MeshBasicMaterial({
          visible: false,
          side
        })
      );

    if (this.picker) {
      this.picker.name = "transform-handle-picker";
      this.picker.frustumCulled = false;
      this.add(this.picker);
    }
  }

  get state(): GizmoHandleState {
    return this.#state;
  }

  set state(
    state: GizmoHandleState
  ) {
    if (state === this.#state) {
      return;
    }

    this.#state = state;
    let color = this.#color;
    if (state === "active") {
      color = this.#activeColor;
    }
    else if (state === "hovered") {
      color = this.#hoverColor;
    }
    this.visual.color.copy(color);
  }

  orderByDepth(
    rank: number
  ): void {
    this.visual.order = this.#visualOrder +
      (THREE.MathUtils.clamp(rank, 0, 1) * kMaxDepthRank);
  }

  accepts(
    _worldPoint: THREE.Vector3
  ): boolean {
    return true;
  }

  override dispose(): void {
    if (this.#disposed) {
      return;
    }

    this.#disposed = true;
    this.picker?.geometry.dispose();
    this.picker?.material.dispose();
    this.clear();
  }
}
