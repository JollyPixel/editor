// Import Internal Dependencies
import { boundingRect } from "../../uv/geometry/geometry.ts";
import {
  UV_RESIZE_CURSORS,
  resizeHandleAt,
  type UVResizeHit
} from "./resizeHandles.ts";
import {
  UVGesture,
  type UVSnap
} from "./UVGesture.ts";
import { UVPickCycle } from "./UVPickCycle.ts";
import type {
  UVMap,
  UVMove
} from "../../uv/map/UVMap.ts";
import type {
  UVRegionLayer
} from "../../rendering/overlays/UVRegions.ts";
import type { ScreenProjection } from "../../rendering/Viewport.ts";
import type { TextureGrid } from "../../grid/TextureGrid.ts";
import type {
  MirrorAxis,
  RotationDirection,
  Vec2
} from "../../types.ts";

export interface UVControllerOptions {
  uvMap: UVMap;
  overlay: UVRegionLayer;
  /**
   * Clears the selection when a click lands outside every visible region.
   * @default true
   */
  deselectOnEmptyClick?: boolean;
  viewport: ScreenProjection;
  grid: TextureGrid;
  resizable?: boolean;
  mirrorable?: boolean;
}

export interface UVTool {
  resizable: boolean;
  mirrorable: boolean;
  mirror(axis: MirrorAxis): boolean;
}

export class UVController implements UVTool {
  mirrorable: boolean;

  #uvMap: UVMap;
  #overlay: UVRegionLayer;
  #gesture: UVGesture | null = null;
  #picks: UVPickCycle;
  #deselectOnEmptyClick: boolean;
  #viewport: ScreenProjection;
  #grid: TextureGrid;
  #resizable: boolean;
  #active = false;
  #hoverPoint: Vec2 | null = null;
  #lineHeld = false;
  #snapBypassed = false;

  constructor(
    options: UVControllerOptions
  ) {
    this.#uvMap = options.uvMap;
    this.#overlay = options.overlay;
    this.#picks = new UVPickCycle(options.uvMap);
    this.#deselectOnEmptyClick = options.deselectOnEmptyClick ?? true;
    this.#viewport = options.viewport;
    this.#grid = options.grid;
    this.#resizable = options.resizable ?? false;
    this.#overlay.resizable = this.#resizable;
    this.mirrorable = options.mirrorable ?? true;
  }

  get resizable(): boolean {
    return this.#resizable;
  }

  set resizable(
    value: boolean
  ) {
    if (this.#resizable === value) {
      return;
    }
    if (!value) {
      this.cancelDrag();
    }
    this.#resizable = value;
    this.#overlay.resizable = value;
  }

  get active(): boolean {
    return this.#active;
  }

  set active(
    value: boolean
  ) {
    this.#active = value;
    this.#overlay.editing = value;
  }

  get cursor(): string {
    if (this.#gesture !== null) {
      return this.#gesture.cursor;
    }

    const hit = this.#hoverPoint === null ?
      null :
      this.#resizeHit(this.#hoverPoint);

    return hit === null ? "grab" : UV_RESIZE_CURSORS[hit.handle];
  }

  get lineHeld(): boolean {
    return this.#lineHeld;
  }

  set lineHeld(
    value: boolean
  ) {
    if (this.#lineHeld === value) {
      return;
    }

    this.#lineHeld = value;
    this.#refreshDrag();
  }

  get snapBypassed(): boolean {
    return this.#snapBypassed;
  }

  set snapBypassed(
    value: boolean
  ) {
    if (this.#snapBypassed === value) {
      return;
    }

    this.#snapBypassed = value;
    this.#refreshDrag();
  }

  hover(
    point: Vec2 | null
  ): void {
    this.#hoverPoint = point === null ?
      null :
      {
        x: point.x,
        y: point.y
      };
  }

  handleStart(
    point: Vec2
  ): void {
    const pointer = this.#viewport.toTexture(point);
    const handle = this.#resizeHit(point);
    if (handle !== null) {
      this.#picks.reset();
      this.#gesture = UVGesture.resize(
        this.#uvMap,
        { id: handle.id, slot: handle.slot, rect: handle.rect, origin: pointer },
        handle.handle
      );
      this.#showPreview(this.#gesture);

      return;
    }

    const position = {
      x: Math.floor(pointer.x),
      y: Math.floor(pointer.y)
    };
    const pick = this.#picks.press(position);
    if (pick === null) {
      if (this.#deselectOnEmptyClick) {
        this.#uvMap.select(null);
      }

      return;
    }

    const { region, face, geometry } = pick;
    if (this.#overlay.isPeerDragging(region.id)) {
      return;
    }

    const grouped = region.movementScope === "region";
    const dragged: UVMove = {
      id: region.id,
      slot: grouped ? null : face,
      rect: grouped ? region.bounds : boundingRect(geometry)
    };
    this.#gesture = UVGesture.move(
      this.#uvMap,
      {
        ...dragged,
        origin: position
      },
      this.#nestedMoves(dragged)
    );
    this.#showPreview(this.#gesture);
  }

  handleMove(
    point: Vec2
  ): void {
    const gesture = this.#gesture;
    if (gesture?.move(this.#viewport.toTexture(point), this.#snap())) {
      this.#showPreview(gesture);
    }
  }

  handleEnd(): void {
    const gesture = this.#gesture;
    this.#finish(true);
    if (!gesture?.dragged) {
      this.#picks.release();
    }
  }

  cancelDrag(): void {
    this.#picks.reset();
    this.#finish(false);
  }

  rotate(
    direction: RotationDirection
  ): boolean {
    const id = this.#uvMap.selectedRegionId;
    if (id === null || this.#gesture !== null || !this.#uvMap.isEditable(id)) {
      return false;
    }

    return this.#uvMap.rotate(id, direction, this.#uvMap.selectedSlot);
  }

  mirror(
    axis: MirrorAxis
  ): boolean {
    const id = this.#uvMap.selectedRegionId;
    if (!this.mirrorable || id === null || this.#gesture !== null || !this.#uvMap.isEditable(id)) {
      return false;
    }

    return this.#uvMap.mirror(id, axis, this.#uvMap.selectedSlot);
  }

  handleDelete(): boolean {
    const id = this.#uvMap.selectedRegionId;
    if (id === null || !this.#uvMap.isEditable(id)) {
      return false;
    }

    this.#picks.reset();

    return this.#uvMap.delete(id);
  }

  #showPreview(
    gesture: UVGesture
  ): void {
    this.#overlay.showLivePreview(gesture.preview(this.#lineHeld));
  }

  #finish(
    commit: boolean
  ): void {
    const gesture = this.#gesture;
    if (gesture === null) {
      return;
    }

    this.#gesture = null;
    const committed = commit && gesture.commit(this.#lineHeld);
    if (!commit) {
      gesture.restore();
    }
    this.#overlay.showLivePreview(null);
    this.#uvMap.endPreview(gesture.id, committed);
  }

  #snap(): UVSnap {
    const grid = this.#grid;

    return grid.snap && !this.#snapBypassed ?
      (value) => grid.nearestLine(value) :
      (value) => value;
  }

  #refreshDrag(): void {
    const gesture = this.#gesture;
    if (gesture !== null && (gesture.resnap(this.#snap()) || gesture.moved)) {
      this.#showPreview(gesture);
    }
  }

  #nestedMoves(
    dragged: UVMove
  ): UVMove[] {
    return this.#uvMap.targetsWithin(dragged.rect).filter(
      ({ id, slot }) => (id !== dragged.id || slot !== dragged.slot) &&
        !this.#overlay.isPeerDragging(id)
    );
  }

  #resizeHit(
    point: Vec2
  ): UVResizeHit | null {
    const id = this.#uvMap.selectedRegionId;
    if (
      !this.#resizable ||
      id === null ||
      !this.#uvMap.isEditable(id) ||
      this.#overlay.isPeerDragging(id)
    ) {
      return null;
    }

    const region = this.#uvMap.get(id);
    if (!region) {
      return null;
    }

    return resizeHandleAt(
      region.resizeTargets(this.#uvMap.selectedSlot),
      point,
      this.#viewport
    );
  }
}
