// Import Internal Dependencies
import {
  geometryAt,
  boundingRect,
  sameRect
} from "../../geometry/geometry.ts";
import type { UVSlotMap } from "../UVSlotMap.ts";
import { SpreadLayout } from "./SpreadLayout.ts";
import type {
  UVLayout,
  UVMovementScope
} from "./UVLayout.ts";
import {
  UV_EVERY_RESIZE_HANDLE,
  type UVLayoutResizeTarget
} from "./UVResizeTarget.ts";
import type {
  UVGeometry,
  UVSlot
} from "../../geometry/types.ts";
import type {
  MirrorAxis,
  SelectionRect,
  Vec2
} from "../../../types.ts";

export class FreeLayout extends SpreadLayout {
  readonly state = "free";
  readonly movementScope: UVMovementScope = "slot";

  static freeing(
    layout: UVLayout
  ): FreeLayout {
    return new FreeLayout(layout.spreadFaces(), layout.activeSlots);
  }

  slotRect(
    slot: UVSlot | null
  ): SelectionRect {
    return slot === null ? this.bounds : boundingRect(this.faces.get(slot));
  }

  movedTo(
    position: Vec2,
    slot: UVSlot | null
  ): FreeLayout {
    if (!this.isTarget(slot)) {
      return this;
    }

    const geometry = this.faces.get(slot);
    const rect = boundingRect(geometry);
    if (rect.x === position.x && rect.y === position.y) {
      return this;
    }

    return this.#withSlot(slot, geometryAt(geometry, {
      ...rect,
      x: position.x,
      y: position.y
    }));
  }

  resized(
    rect: SelectionRect,
    slot: UVSlot | null
  ): FreeLayout {
    if (!this.isTarget(slot) || sameRect(boundingRect(this.faces.get(slot)), rect)) {
      return this;
    }

    return this.#withSlot(slot, geometryAt(this.faces.get(slot), rect));
  }

  rotated(
    turns: number,
    slot: UVSlot | null
  ): FreeLayout {
    if (!this.isTarget(slot)) {
      return this;
    }

    return this.withFaces(this.faces.rotated(turns, [slot]));
  }

  override canMirror(
    slot: UVSlot | null
  ): slot is UVSlot {
    return this.isTarget(slot) && this.faces.areRects([slot]);
  }

  mirrored(
    axis: MirrorAxis,
    slot: UVSlot | null
  ): FreeLayout {
    if (!this.canMirror(slot)) {
      return this;
    }

    return this.withFaces(this.faces.mirrored(axis, [slot]));
  }

  override withGeometry(
    slot: UVSlot,
    geometry: UVGeometry
  ): FreeLayout {
    return this.isTarget(slot) ? this.#withSlot(slot, geometry) : this;
  }

  resizeTargets(
    selectedSlot: UVSlot | null
  ): UVLayoutResizeTarget[] {
    if (!this.isTarget(selectedSlot)) {
      return [];
    }

    return [
      {
        slot: selectedSlot,
        rect: this.slotRect(selectedSlot),
        handles: UV_EVERY_RESIZE_HANDLE
      }
    ];
  }

  scaledFaces(
    scale: (slot: UVSlot) => Vec2
  ): FreeLayout {
    const faces = this.faces.scaled(scale);

    return faces.equals(this.faces) ? this : this.withFaces(faces);
  }

  withFaces(
    faces: UVSlotMap,
    activeSlots: readonly UVSlot[] = this.activeSlots
  ): FreeLayout {
    return new FreeLayout(faces, activeSlots);
  }

  #withSlot(
    slot: UVSlot,
    geometry: UVGeometry
  ): FreeLayout {
    return this.withFaces(this.faces.withSlot(slot, geometry));
  }
}
