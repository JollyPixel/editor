// Import Third-party Dependencies
import type { Vector3Like } from "three";

// Import Internal Dependencies
import type {
  VoxelEditCommand,
  VoxelLayerCommand
} from "../../commands/types.ts";
import { VoxelTransform } from "../../geometry/VoxelTransform.ts";
import type { VoxelLayer } from "../VoxelLayer.ts";
import type { VoxelLayerStack } from "../VoxelLayerStack.ts";
import {
  turnVoxel,
  VOXEL_ABSENT,
  type PackedVoxel
} from "../storage/packedVoxel.ts";
import {
  cellPartner,
  cellPrimary,
  mergedCell,
  sameCell,
  type VoxelCell
} from "../storage/mergedVoxel.ts";
import type {
  VoxelCellChange,
  VoxelCoord,
  VoxelEditRecorder
} from "../types.ts";
import {
  VOXEL_REACH_OBSERVERS,
  VOXEL_REACH_RECORDERS,
  VoxelEditBatch,
  type VoxelEditBatchFlush,
  type VoxelEditDelivery,
  type VoxelEditWriteOptions
} from "./VoxelEditBatch.ts";
import {
  assertVoxelPatch,
  truncatedVoxelPatch,
  voxelPatchWrites,
  VoxelPatchCursor,
  type VoxelPatch,
  type VoxelPatchWrite
} from "./voxelPatch.ts";
import { VoxelPatchBuilder } from "./VoxelPatchBuilder.ts";

// CONSTANTS
const kUntrackedWrite: VoxelEditWriteOptions = {
  track: false,
  reach: 0
};

export type VoxelWriteMode =
  | "live"
  | "silent"
  | "replay";

export interface VoxelWriterOptions {
  layers: VoxelLayerStack;
  publish: (command: VoxelLayerCommand) => void;
}

export interface VoxelPlacement {
  position: Vector3Like;
  packed: PackedVoxel;
  merge: boolean;
}

type LayerCell = [number, number, number, PackedVoxel, PackedVoxel];

export class VoxelWriter {
  #recorders = new Set<VoxelEditRecorder>();
  #observers = new Set<VoxelEditRecorder>();
  #suspended = 0;
  #layers: VoxelLayerStack;
  #publish: (command: VoxelLayerCommand) => void;
  #batch: VoxelEditBatch | null = null;

  constructor(
    options: VoxelWriterOptions
  ) {
    this.#layers = options.layers;
    this.#publish = options.publish;
  }

  transaction<T>(
    fn: () => T
  ): T {
    if (this.#batch !== null) {
      return fn();
    }

    this.#batch = new VoxelEditBatch(this.#layers.chunkSize);
    try {
      return fn();
    }
    finally {
      const batch = this.#batch;
      this.#batch = null;
      batch.markDirty(this.#layers.toArray());
      this.#flush(batch);
    }
  }

  addRecorder(
    recorder: VoxelEditRecorder,
    includeUnrecorded: boolean
  ): void {
    (includeUnrecorded ? this.#observers : this.#recorders).add(recorder);
  }

  removeRecorder(
    recorder: VoxelEditRecorder
  ): boolean {
    const recorded = this.#recorders.delete(recorder);
    const observed = this.#observers.delete(recorder);

    return recorded || observed;
  }

  unrecorded<T>(
    fn: () => T
  ): T {
    this.#suspended++;
    try {
      return fn();
    }
    finally {
      this.#suspended--;
    }
  }

  flush(): void {
    if (this.#batch !== null) {
      this.#flush(this.#batch);
    }
  }

  rechunk(
    chunkSize: number
  ): void {
    this.flush();
    this.#layers.rechunk(chunkSize);
    if (this.#batch !== null) {
      this.#batch = new VoxelEditBatch(chunkSize);
    }
  }

  write(
    layer: VoxelLayer | undefined,
    command: VoxelEditCommand,
    mode: VoxelWriteMode
  ): VoxelEditCommand | null {
    if (command.action === "voxels-patched") {
      assertVoxelPatch(command.metadata);
    }

    const reach = this.#computeObserverReach(mode);
    const batch = mode === "replay" ? null : this.#batch;
    if (
      command.action === "voxels-patched" &&
      layer !== undefined &&
      batch === null &&
      reach === 0 &&
      mode !== "replay"
    ) {
      return this.#patchDirect(layer, command.metadata);
    }

    const writes = decodeVoxelWrites(command, layer);
    if (layer === undefined) {
      assertNothingPlaced(command.layerId, writes);

      return null;
    }
    if (batch !== null) {
      this.#writeBatched(batch, layer, writes, mode, reach);

      return null;
    }

    const flushed = this.#patchTracked(layer, writes, reach);
    if (flushed === null) {
      return null;
    }

    return command.action === "voxels-patched" ?
      patched(layer.id, flushed.patch) :
      command;
  }

  place(
    layer: VoxelLayer | undefined,
    layerId: string,
    placements: readonly VoxelPlacement[],
    mode: "live" | "silent"
  ): VoxelEditCommand | null {
    if (layer === undefined) {
      assertNothingPlaced(layerId, placements);

      return null;
    }

    const reach = this.#computeObserverReach(mode);
    const batch = this.#batch;
    if (batch !== null) {
      const options = {
        track: mode !== "silent",
        reach
      };
      for (const placement of placements) {
        const { packed, partner } = placedCell(layer, placement);
        batch.write(layer, placement.position, packed, partner, options);
      }

      return null;
    }

    const patch = mode === "live" ? new VoxelPatchBuilder() : null;
    this.#placeNow(layer, placements, reach, patch);

    return patch === null || patch.cellCount === 0 ?
      null :
      patched(layer.id, patch.toPatch());
  }

  #writeBatched(
    batch: VoxelEditBatch,
    layer: VoxelLayer,
    writes: readonly VoxelPatchWrite[],
    mode: VoxelWriteMode,
    reach: number
  ): void {
    const options = {
      track: mode !== "silent",
      reach
    };
    for (const { position, packed, partner } of writes) {
      batch.write(
        layer,
        position,
        cellPrimary(packed, partner),
        cellPartner(packed, partner),
        options
      );
    }
  }

  #placeNow(
    layer: VoxelLayer,
    placements: readonly VoxelPlacement[],
    reach: number,
    patch: VoxelPatchBuilder | null
  ): void {
    const changes: VoxelCellChange[] = [];
    for (const placement of placements) {
      const { position } = placement;
      const { packed, partner } = placedCell(layer, placement);
      const before = reach === 0 ?
        packed :
        layer.packedAt(position);
      const beforePartner = reach === 0 ?
        partner :
        layer.partnerAt(position);
      layer.writePackedAt(position, packed, partner);
      patch?.push(position, packed, partner);
      for (const candidate of this.#layers) {
        candidate.markCellDirty(position);
      }

      if (!sameCell(before, beforePartner, packed, partner)) {
        changes.push({
          layerId: layer.id,
          position: {
            x: position.x,
            y: position.y,
            z: position.z
          },
          before,
          after: packed,
          beforePartner,
          afterPartner: partner
        });
      }
    }
    this.#deliver({
      changes: (reach & VOXEL_REACH_RECORDERS) === 0 ? [] : changes,
      observed: (reach & VOXEL_REACH_OBSERVERS) === 0 ? [] : changes
    });
  }

  #patchTracked(
    layer: VoxelLayer,
    writes: readonly VoxelPatchWrite[],
    reach: number
  ): VoxelEditBatchFlush | null {
    const batch = new VoxelEditBatch(this.#layers.chunkSize);
    this.#writeBatched(batch, layer, writes, "live", reach);
    batch.markDirty(this.#layers.toArray());

    const [flushed] = batch.drain();
    if (flushed === undefined) {
      return null;
    }
    this.#deliver(flushed);

    return flushed;
  }

  #patchDirect(
    layer: VoxelLayer,
    patch: VoxelPatch
  ): VoxelEditCommand | null {
    const cursor = new VoxelPatchCursor(patch);
    const batch = new VoxelEditBatch(this.#layers.chunkSize);
    let written = 0;
    try {
      while (cursor.advance()) {
        batch.write(
          layer,
          cursor,
          cursor.packed,
          cursor.partner,
          kUntrackedWrite
        );
        written++;
      }
    }
    catch (error) {
      if (written > 0) {
        this.#publish(patched(layer.id, truncatedVoxelPatch(patch, written)));
      }

      throw error;
    }
    finally {
      batch.markDirty(this.#layers.toArray());
    }

    return written > 0 ?
      patched(layer.id, truncatedVoxelPatch(patch, written)) :
      null;
  }

  #flush(
    batch: VoxelEditBatch
  ): void {
    for (const flushed of batch.drain()) {
      this.#deliver(flushed);
      this.#publish(patched(flushed.layer.id, flushed.patch));
    }
  }

  #computeObserverReach(
    mode: VoxelWriteMode
  ): number {
    if (mode !== "live") {
      return 0;
    }

    const recorders = this.#suspended === 0 && this.#recorders.size > 0 ?
      VOXEL_REACH_RECORDERS :
      0;

    return recorders |
      (this.#observers.size > 0 ? VOXEL_REACH_OBSERVERS : 0);
  }

  #deliver(
    flushed: VoxelEditDelivery
  ): void {
    if (flushed.changes.length > 0) {
      for (const recorder of this.#recorders) {
        recorder.record(flushed.changes);
      }
    }
    if (flushed.observed.length > 0) {
      for (const recorder of this.#observers) {
        recorder.record(flushed.observed);
      }
    }
  }
}

function decodeVoxelWrites(
  command: VoxelEditCommand,
  layer: VoxelLayer | undefined
): VoxelPatchWrite[] {
  if (command.action === "voxels-patched") {
    return Array.from(voxelPatchWrites(command.metadata));
  }

  return layer === undefined ?
    [] :
    transformWrites(
      layer,
      VoxelTransform.fromPacked(VoxelTransform.pack(command.metadata))
    );
}

function assertNothingPlaced(
  layerId: string,
  writes: readonly Pick<VoxelPatchWrite, "packed">[]
): void {
  if (writes.some(({ packed }) => packed !== VOXEL_ABSENT)) {
    throw new Error(
      `VoxelWorld: layer "${layerId}" does not exist.`
    );
  }
}

function placedCell(
  layer: VoxelLayer,
  placement: VoxelPlacement
): VoxelCell {
  const { position, packed, merge } = placement;

  return merge ?
    mergedCell(
      {
        packed: layer.packedAt(position),
        partner: layer.partnerAt(position)
      },
      packed
    ) :
    {
      packed,
      partner: VOXEL_ABSENT
    };
}

function patched(
  layerId: string,
  patch: VoxelPatch
): VoxelEditCommand {
  return {
    action: "voxels-patched",
    layerId,
    metadata: patch
  };
}

function transformWrites(
  layer: VoxelLayer,
  transform: VoxelTransform
): VoxelPatchWrite[] {
  if (transform.equals(VoxelTransform.Identity)) {
    return [];
  }

  const { x: ox, y: oy, z: oz } = layer.position;
  const cells = Array.from(
    layer.localVoxels(),
    ([x, y, z, packed, partner]): LayerCell => [
      x + ox,
      y + oy,
      z + oz,
      packed,
      partner
    ]
  );
  if (cells.length === 0) {
    return [];
  }

  const pivot = transformPivot(cells);
  const targets = new Set<string>();
  const writes: VoxelPatchWrite[] = [];
  for (const [x, y, z, packed, partner] of cells) {
    const offset = transform.transformOffset({
      x: (2 * x) + 1 - pivot.x,
      y: (2 * y) + 1 - pivot.y,
      z: (2 * z) + 1 - pivot.z
    });
    const position = {
      x: (pivot.x + offset.x - 1) / 2,
      y: (pivot.y + offset.y - 1) / 2,
      z: (pivot.z + offset.z - 1) / 2
    };

    targets.add(`${position.x},${position.y},${position.z}`);
    writes.push({
      position,
      packed: turnVoxel(packed, transform),
      partner: turnVoxel(partner, transform)
    });
  }
  for (const [x, y, z] of cells) {
    if (!targets.has(`${x},${y},${z}`)) {
      writes.push({
        position: { x, y, z },
        packed: VOXEL_ABSENT,
        partner: VOXEL_ABSENT
      });
    }
  }

  return writes;
}

function transformPivot(
  cells: readonly LayerCell[]
): VoxelCoord {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const cell of cells) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], cell[axis]);
      max[axis] = Math.max(max[axis], cell[axis]);
    }
  }

  const x = min[0] + max[0] + 1;
  const y = min[1] + max[1] + 1;
  const z = min[2] + max[2] + 1;
  if (((x + z) & 1) === 0) {
    return { x, y, z };
  }

  const step = ((x + z) & 3) === 3 ? 1 : -1;

  return ((x + z) & 3) === ((x - z) & 3) ?
    { x: x + step, y, z } :
    { x, y, z: z + step };
}
