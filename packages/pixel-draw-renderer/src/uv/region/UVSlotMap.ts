// Import Internal Dependencies
import type {
  MirrorAxis,
  SelectionRect,
  Vec2
} from "../../types.ts";
import {
  copyGeometry,
  geometryAt,
  geometryKey,
  isRectGeometry,
  geometryRotation,
  mirrorRect,
  quarterTurn,
  boundingRect,
  rotateGeometry,
  rotateRect,
  sameOrientation
} from "../geometry/geometry.ts";
import {
  DEFAULT_UV_SLOTS,
  type UVSlot,
  type UVGeometry
} from "../geometry/types.ts";

export class UVSlotMap {
  readonly #slots: Map<UVSlot, UVGeometry>;

  static shared(
    geometry: UVGeometry,
    faces: readonly UVSlot[] = DEFAULT_UV_SLOTS
  ): UVSlotMap {
    return new UVSlotMap(
      Object.fromEntries(faces.map((face) => [face, geometry]))
    );
  }

  constructor(
    slots: Record<UVSlot, UVGeometry>
  ) {
    const entries = Object.entries(slots);
    if (entries.length === 0) {
      throw new RangeError("A UV slot map must contain at least one slot");
    }

    this.#slots = new Map(
      entries.map(([slot, geometry]) => [slot, copyGeometry(geometry)])
    );
  }

  get slots(): readonly UVSlot[] {
    return [...this.#slots.keys()];
  }

  has(
    face: UVSlot
  ): boolean {
    return this.#slots.has(face);
  }

  get(
    face: UVSlot
  ): UVGeometry {
    const geometry = this.#slots.get(face);
    if (geometry === undefined) {
      throw new RangeError(`Unknown UV slot "${face}"`);
    }

    return copyGeometry(geometry);
  }

  withSlot(
    slot: UVSlot,
    geometry: UVGeometry
  ): UVSlotMap {
    if (!this.#slots.has(slot)) {
      throw new RangeError(`Unknown UV slot "${slot}"`);
    }

    return this.withSlots(new Map([[slot, geometry]]));
  }

  withSlots(
    entries: ReadonlyMap<UVSlot, UVGeometry>
  ): UVSlotMap {
    return this.#mapped((geometry, slot) => entries.get(slot) ?? geometry);
  }

  reslotted(
    slots: readonly UVSlot[],
    added: (slot: UVSlot) => UVGeometry
  ): UVSlotMap {
    return new UVSlotMap(
      Object.fromEntries(
        slots.map((slot) => [slot, this.#slots.get(slot) ?? added(slot)])
      )
    );
  }

  scaled(
    scale: (slot: UVSlot) => Vec2
  ): UVSlotMap {
    return this.#mapped((geometry, slot) => {
      const rect = boundingRect(geometry);
      const factor = scale(slot);
      const turned = geometryRotation(geometry) % 2 === 1;

      return geometryAt(geometry, {
        ...rect,
        width: Math.max(1, Math.round(rect.width * (turned ? factor.y : factor.x))),
        height: Math.max(1, Math.round(rect.height * (turned ? factor.x : factor.y)))
      });
    });
  }

  stackedAt(
    origin: Vec2
  ): UVSlotMap {
    return this.#mapped((geometry) => geometryAt(geometry, {
      ...boundingRect(geometry),
      x: origin.x,
      y: origin.y
    }));
  }

  translated(
    dx: number,
    dy: number
  ): UVSlotMap {
    return this.#mapped((geometry) => {
      const rect = boundingRect(geometry);

      return geometryAt(geometry, {
        ...rect,
        x: rect.x + dx,
        y: rect.y + dy
      });
    });
  }

  rotated(
    turns: number,
    slots: readonly UVSlot[] = this.slots
  ): UVSlotMap {
    return this.#mapped((geometry, slot) => (
      slots.includes(slot) ? rotateGeometry(geometry, turns) : geometry
    ));
  }

  rotatedWithin(
    frame: SelectionRect,
    turns: number
  ): UVSlotMap {
    return this.#mapped((source) => {
      let geometry = source;
      let height = frame.height;
      let width = frame.width;
      for (let turn = 0; turn < quarterTurn(turns); turn++) {
        const rect = boundingRect(geometry);
        geometry = geometryAt(rotateGeometry(geometry, 1), {
          ...rotateRect(rect, 1),
          x: frame.x + height - (rect.y - frame.y + rect.height),
          y: frame.y + (rect.x - frame.x)
        });
        [width, height] = [height, width];
      }

      return geometry;
    });
  }

  areRects(
    slots: readonly UVSlot[] = this.slots
  ): boolean {
    return slots.every((slot) => {
      const geometry = this.#slots.get(slot);

      return geometry !== undefined && isRectGeometry(geometry);
    });
  }

  mirrored(
    axis: MirrorAxis,
    slots: readonly UVSlot[] = this.slots
  ): UVSlotMap {
    return this.#mapped((geometry, slot) => (
      slots.includes(slot) && isRectGeometry(geometry) ?
        mirrorRect(geometry, axis) :
        geometry
    ));
  }

  mirroredWithin(
    frame: SelectionRect,
    axis: MirrorAxis
  ): UVSlotMap {
    return this.mirrored(axis).#mapped((geometry) => {
      const rect = boundingRect(geometry);

      return geometryAt(geometry, axis === "horizontal" ?
        {
          ...rect,
          x: (2 * frame.x) + frame.width - rect.x - rect.width
        } :
        {
          ...rect,
          y: (2 * frame.y) + frame.height - rect.y - rect.height
        });
    });
  }

  equals(
    other: UVSlotMap
  ): boolean {
    if (other.#slots.size !== this.#slots.size) {
      return false;
    }

    return [...this.#slots].every(([slot, geometry]) => {
      const theirs = other.#slots.get(slot);

      return theirs !== undefined &&
        geometryKey(theirs) === geometryKey(geometry) &&
        sameOrientation(theirs, geometry);
    });
  }

  toJSON(): Record<UVSlot, UVGeometry> {
    return Object.fromEntries(
      [...this.#slots].map(([slot, geometry]) => [slot, copyGeometry(geometry)])
    );
  }

  #mapped(
    transform: (geometry: UVGeometry, slot: UVSlot) => UVGeometry
  ): UVSlotMap {
    return new UVSlotMap(
      Object.fromEntries(
        [...this.#slots].map(([slot, geometry]) => [slot, transform(geometry, slot)])
      )
    );
  }
}
