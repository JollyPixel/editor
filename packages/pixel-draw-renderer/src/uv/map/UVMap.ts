// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type {
  MirrorAxis,
  RotationDirection,
  SelectionRect,
  Vec2
} from "../../types.ts";
import { UVBounds } from "./UVBounds.ts";
import {
  UVRegionFactory,
  type UVRegionCreateOptions
} from "./UVRegionFactory.ts";
import {
  UVNet,
  UVRegion,
  type UVSlot,
  type UVRegionData,
  type UVResizeOptions,
  type UVRegionState
} from "../region/UVRegion.ts";
import { RectArea } from "../../utils/RectArea.ts";
import type {
  UVMapEvent,
  UVOrientationOperation
} from "./UVMap.events.ts";

export type {
  UVMapEvent,
  UVMapEventType,
  UVMapListener,
  UVOrientationOperation,
  UVRegionOrientationChange
} from "./UVMap.events.ts";
export type {
  UVRegionCreateOptions,
  UVSlotGeometryTemplate,
  UVSlotSize
} from "./UVRegionFactory.ts";
export type { UVBounds } from "./UVBounds.ts";

export interface UVMapOptions {
  getCanvasSize: () => Vec2;
  batch?: (apply: () => void) => void;
}

export interface UVMove {
  id: string;
  rect: SelectionRect;
  slot: UVSlot | null;
}

export type UVLabelScope = "all" | "selected";

type UVRegionChange = (
  region: UVRegion,
  previous: UVRegionData
) => void;

interface UVMovement {
  region: UVRegion;
  target: UVSlot | null;
}

export class UVMap extends Emitter<
  UVMapEvent
> implements Iterable<UVRegion> {
  net: UVNet = UVNet.packed;

  #getCanvasSize: () => Vec2;
  #batch: (apply: () => void) => void;
  #factory: UVRegionFactory;
  #regions = new Map<string, UVRegion>();
  #selectedRegionId: string | null = null;
  #selectedSlot: UVSlot | null = null;
  #showAll = false;
  #showRegionLabels = false;
  #showSizeLabels = false;
  #labelScope: UVLabelScope = "all";
  #overflow = 0;
  #lockedIds: ReadonlySet<string> = new Set();
  #hiddenIds: ReadonlySet<string> = new Set();

  constructor(
    options: UVMapOptions
  ) {
    super();
    this.#getCanvasSize = options.getCanvasSize;
    this.#batch = options.batch ?? ((apply) => apply());
    this.#factory = new UVRegionFactory(options.getCanvasSize);
  }

  get regions(): IterableIterator<UVRegion> {
    return this.#regions.values();
  }

  [Symbol.iterator](): IterableIterator<UVRegion> {
    return this.#regions.values();
  }

  get selectedRegionId(): string | null {
    return this.#selectedRegionId;
  }

  get selectedSlot(): UVSlot | null {
    return this.#selectedSlot;
  }

  get showAll(): boolean {
    return this.#showAll;
  }

  set showAll(
    value: boolean
  ) {
    if (this.#showAll === value) {
      return;
    }

    this.#showAll = value;
    this.emit("visibility-changed", { showAll: value });
    this.emit("changed");
  }

  get showRegionLabels(): boolean {
    return this.#showRegionLabels;
  }

  set showRegionLabels(
    value: boolean
  ) {
    if (this.#showRegionLabels === value) {
      return;
    }

    this.#showRegionLabels = value;
    this.emit("label-visibility-changed", { showRegionLabels: value });
    this.emit("changed");
  }

  get showSizeLabels(): boolean {
    return this.#showSizeLabels;
  }

  set showSizeLabels(
    value: boolean
  ) {
    if (this.#showSizeLabels === value) {
      return;
    }

    this.#showSizeLabels = value;
    this.emit("size-label-visibility-changed", { showSizeLabels: value });
    this.emit("changed");
  }

  get labelScope(): UVLabelScope {
    return this.#labelScope;
  }

  set labelScope(
    value: UVLabelScope
  ) {
    if (this.#labelScope === value) {
      return;
    }

    this.#labelScope = value;
    this.emit("label-scope-changed", { labelScope: value });
    this.emit("changed");
  }

  get overflow(): number {
    return this.#overflow;
  }

  set overflow(
    value: number
  ) {
    const overflow = Number.isNaN(value) ? 0 : Math.max(0, Math.floor(value));
    if (this.#overflow === overflow) {
      return;
    }

    this.#overflow = overflow;
    this.emit("changed");
  }

  get lockedIds(): ReadonlySet<string> {
    return new Set(this.#lockedIds);
  }

  set lockedIds(
    ids: Iterable<string>
  ) {
    const next = new Set(ids);
    if (this.#sameIds(this.#lockedIds, next)) {
      return;
    }

    this.#lockedIds = next;
    this.emit("changed");
  }

  get hiddenIds(): ReadonlySet<string> {
    return new Set(this.#hiddenIds);
  }

  set hiddenIds(
    ids: Iterable<string>
  ) {
    const next = new Set(ids);
    if (this.#sameIds(this.#hiddenIds, next)) {
      return;
    }

    this.#hiddenIds = next;
    this.emit("changed");
  }

  get bounds(): UVBounds {
    return new UVBounds(this.#getCanvasSize(), this.#overflow);
  }

  get(
    id: string
  ): UVRegion | undefined {
    return this.#regions.get(id);
  }

  canvasSize(): Vec2 {
    return this.#getCanvasSize();
  }

  isVisible(
    id: string
  ): boolean {
    return !this.#hiddenIds.has(id) &&
      (this.#showAll || this.#selectedRegionId === id);
  }

  isLocked(
    id: string
  ): boolean {
    return this.#lockedIds.has(id);
  }

  isEditable(
    id: string
  ): boolean {
    return this.isVisible(id) && !this.isLocked(id);
  }

  #sameIds(
    current: ReadonlySet<string>,
    next: ReadonlySet<string>
  ): boolean {
    return current.size === next.size &&
      [...next].every((id) => current.has(id));
  }

  select(
    id: string | null,
    slot: UVSlot | null = null
  ): void {
    if (this.#applySelection(id, slot)) {
      this.#emitSelectionChanged();
      this.emit("changed");
    }
  }

  create(
    options: UVRegionCreateOptions
  ): UVRegion {
    const region = this.#factory.create(options, this.net);

    this.#regions.set(region.id, region);
    this.emit("region-created", { region });
    this.emit("changed");

    return region;
  }

  restore(
    value: UVRegion | UVRegionData
  ): UVRegion {
    const region = UVRegion.from(value);
    if (this.#regions.has(region.id)) {
      this.restoreState(region);

      return region;
    }

    this.#regions.set(region.id, region);
    this.emit("region-created", { region });
    this.emit("changed");

    return region;
  }

  delete(
    id: string
  ): boolean {
    return this.#deleteWhere((region) => region.id === id) > 0;
  }

  clear(
    filter: (region: UVRegion) => boolean = () => true
  ): void {
    this.#deleteWhere(filter);
    if (this.#regions.size === 0) {
      this.#factory.reset();
    }
  }

  move(
    id: string,
    rect: SelectionRect,
    slot: UVSlot | null = null
  ): boolean {
    return !this.isLocked(id) &&
      this.#moveWithin(this.bounds, id, rect, slot);
  }

  restoreMove(
    id: string,
    rect: SelectionRect,
    slot: UVSlot | null = null
  ): boolean {
    return this.#moveWithin(
      new UVBounds(this.#getCanvasSize(), Infinity),
      id,
      rect,
      slot
    );
  }

  #moveWithin(
    bounds: UVBounds,
    id: string,
    rect: SelectionRect,
    slot: UVSlot | null
  ): boolean {
    const movement = this.#movement(this.#regions.get(id), slot);
    if (movement === null) {
      return false;
    }

    const { region, target } = movement;
    const moved = bounds.move(region, rect, target);
    this.#regions.set(id, moved);
    this.emit("region-moved", {
      region: moved,
      face: target,
      previousRect: region.slotRect(target)
    });
    this.emit("changed");

    return true;
  }

  previewMove(
    id: string,
    rect: SelectionRect,
    slot: UVSlot | null = null
  ): UVRegion | null {
    return this.previewMoveGroup([{ id, rect, slot }])[0] ?? null;
  }

  targetsWithin(
    rect: SelectionRect
  ): UVMove[] {
    const area = new RectArea(rect);
    const targets: UVMove[] = [];

    for (const region of this.#regions.values()) {
      if (!this.isEditable(region.id)) {
        continue;
      }

      const slots = region.movementScope === "region" ?
        [null] :
        region.activeSlots;
      for (const slot of slots) {
        const slotRect = region.slotRect(slot);
        if (area.contains(slotRect)) {
          targets.push({
            id: region.id,
            rect: slotRect,
            slot
          });
        }
      }
    }

    return targets;
  }

  moveGroup(
    moves: readonly UVMove[]
  ): boolean {
    let moved = false;
    this.#batch(() => {
      for (const { id, rect, slot } of moves) {
        moved = this.move(id, rect, slot) || moved;
      }
    });

    return moved;
  }

  previewMoveGroup(
    moves: readonly UVMove[]
  ): UVRegion[] {
    const previews = new Map<string, {
      region: UVRegion;
      face: UVSlot | null;
    }>();
    for (const { id, rect, slot } of moves) {
      const folded = previews.get(id);
      const movement = this.#movement(
        folded?.region ?? this.#editable(id),
        slot
      );
      if (movement === null) {
        continue;
      }

      previews.set(id, {
        region: this.bounds.move(movement.region, rect, movement.target),
        face: folded === undefined ? movement.target : null
      });
    }

    return [...previews.values()].map(
      ({ region, face }) => this.#previewed(region, face)
    );
  }

  resize(
    id: string,
    rect: SelectionRect,
    slot: UVSlot | null = null,
    options: UVResizeOptions = {}
  ): boolean {
    return !this.isLocked(id) && this.#replace(
      id,
      (region) => this.bounds.resize(region, rect, slot, options),
      this.#stateChanged
    );
  }

  previewResize(
    id: string,
    rect: SelectionRect,
    slot: UVSlot | null = null,
    options: UVResizeOptions = {}
  ): UVRegion | null {
    const region = this.#editable(id);
    if (!region) {
      return null;
    }

    return this.#previewed(this.bounds.resize(region, rect, slot, options), slot);
  }

  endPreview(
    id: string,
    committed: boolean
  ): void {
    this.emit("region-drag-ended", { id, committed });
  }

  applyState(
    id: string,
    state: UVRegionState,
    slot: UVSlot | null = null
  ): boolean {
    return !this.isLocked(id) && this.#replace(
      id,
      (region) => this.#withState(region, state, slot),
      this.#stateChange(state === "unfolded" ? this.net : null)
    );
  }

  unfold(
    id: string,
    net: UVNet = this.net
  ): boolean {
    return !this.isLocked(id) && this.#replace(
      id,
      (region) => this.#unfolded(region, net),
      this.#stateChange(net)
    );
  }

  rename(
    id: string,
    name: string
  ): boolean {
    return this.#replace(
      id,
      (region) => region.renamed(name),
      this.#stateChanged
    );
  }

  restoreState(
    value: UVRegion | UVRegionData
  ): boolean {
    const next = UVRegion.from(value);

    return this.#replace(next.id, () => next, this.#stateChanged);
  }

  rotate(
    id: string,
    direction: RotationDirection,
    slot: UVSlot | null = null
  ): boolean {
    return this.#reorient(
      id,
      slot,
      "rotate",
      (region, face) => this.bounds.clamp(region.rotated(direction, face), face)
    );
  }

  mirror(
    id: string,
    axis: MirrorAxis,
    slot: UVSlot | null = null
  ): boolean {
    return this.#reorient(
      id,
      slot,
      "mirror",
      (region, face) => region.mirrored(axis, face)
    );
  }

  restoreOrientation(
    value: UVRegion | UVRegionData,
    operation: UVOrientationOperation,
    face: UVSlot | null = null
  ): boolean {
    const next = UVRegion.from(value);

    return this.#replace(
      next.id,
      () => next,
      this.#reoriented(face, operation)
    );
  }

  #reorient(
    id: string,
    slot: UVSlot | null,
    operation: UVOrientationOperation,
    transform: (region: UVRegion, face: UVSlot | null) => UVRegion
  ): boolean {
    const movement = this.#movement(this.#editable(id), slot);
    if (movement === null) {
      return false;
    }

    const face = movement.target;

    return this.#replace(
      id,
      (region) => transform(region, face),
      this.#reoriented(face, operation)
    );
  }

  #withState(
    region: UVRegion,
    state: UVRegionState,
    slot: UVSlot | null
  ): UVRegion {
    switch (state) {
      case "stacked":
        return region.stack(slot);
      case "unfolded":
        return region.state === "unfolded" ?
          region :
          this.#unfolded(region, this.net);
      case "free":
        return region.free();
      default:
        return state satisfies never;
    }
  }

  #unfolded(
    region: UVRegion,
    net: UVNet
  ): UVRegion {
    return this.bounds.clamp(region.unfold(net));
  }

  #replace(
    id: string,
    transform: (region: UVRegion) => UVRegion,
    announce: UVRegionChange
  ): boolean {
    const region = this.#regions.get(id);
    if (!region) {
      return false;
    }

    const next = transform(region);
    if (next === region) {
      return false;
    }

    this.#regions.set(id, next);
    const selectionChanged = this.#applySelection(
      this.#selectedRegionId,
      this.#selectedSlot
    );
    announce(next, region.toJSON());
    if (selectionChanged) {
      this.#emitSelectionChanged();
    }
    this.emit("changed");

    return true;
  }

  readonly #stateChanged = this.#stateChange(null);

  #stateChange(
    net: UVNet | null
  ): UVRegionChange {
    return (region, previous) => {
      this.emit("region-state-changed", { region, previous, net });
    };
  }

  #reoriented(
    face: UVSlot | null,
    operation: UVOrientationOperation
  ): UVRegionChange {
    return (region, previous) => {
      this.emit("region-reoriented", {
        region,
        previous,
        face,
        operation
      });
    };
  }

  #deleteWhere(
    filter: (region: UVRegion) => boolean
  ): number {
    const removed = [...this.#regions.values()].filter(filter);
    for (const region of removed) {
      this.#regions.delete(region.id);
    }

    const selectionChanged = removed.some((region) => region.id === this.#selectedRegionId);
    if (selectionChanged) {
      this.#selectedRegionId = null;
      this.#selectedSlot = null;
    }
    for (const region of removed) {
      this.emit("region-deleted", { region });
    }
    if (selectionChanged) {
      this.#emitSelectionChanged();
    }
    if (removed.length > 0) {
      this.emit("changed");
    }

    return removed.length;
  }

  #editable(
    id: string
  ): UVRegion | undefined {
    return this.isLocked(id) ? undefined : this.#regions.get(id);
  }

  #movement(
    region: UVRegion | undefined,
    slot: UVSlot | null
  ): UVMovement | null {
    if (region === undefined) {
      return null;
    }
    if (region.movementScope === "region") {
      return {
        region,
        target: null
      };
    }

    return region.isTarget(slot) ?
      {
        region,
        target: slot
      } :
      null;
  }

  #applySelection(
    id: string | null,
    slot: UVSlot | null
  ): boolean {
    if (id === null) {
      const changed = this.#selectedRegionId !== null || this.#selectedSlot !== null;
      this.#selectedRegionId = null;
      this.#selectedSlot = null;

      return changed;
    }

    const region = this.#regions.get(id);
    if (!region) {
      return false;
    }

    let nextSlot: UVSlot | null = null;
    if (region.movementScope === "slot") {
      nextSlot = region.isTarget(slot) ? slot : region.activeSlots[0];
    }
    const changed = this.#selectedRegionId !== id || this.#selectedSlot !== nextSlot;
    this.#selectedRegionId = id;
    this.#selectedSlot = nextSlot;

    return changed;
  }

  #emitSelectionChanged(): void {
    this.emit("selection-changed", {
      selectedRegionId: this.#selectedRegionId,
      selectedSlot: this.#selectedSlot
    });
  }

  #previewed(
    region: UVRegion,
    slot: UVSlot | null
  ): UVRegion {
    this.emit("region-dragging", {
      region,
      face: region.movementScope === "slot" ? slot : null
    });

    return region;
  }
}
