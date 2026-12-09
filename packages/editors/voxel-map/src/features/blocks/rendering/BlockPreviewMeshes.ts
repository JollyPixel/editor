// Import Third-party Dependencies
import type * as THREE from "three";
import { disposeObject3D } from "@jolly-pixel/backend.three";
import type {
  BlockPieces,
  ResolvedBlockDefinition
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type { BlockRenderSources } from "./BlockRenderSources.ts";
import type { BlockRenderChanges } from "./BlockRenderChanges.ts";
import { buildBlockPreviewMesh } from "./blockPreviewMesh.ts";

export interface BlockPreviewEntry {
  readonly block: ResolvedBlockDefinition;
  readonly mesh: THREE.Mesh;
  readonly emptySlots: string;
}

export class BlockPreviewMeshes {
  readonly #sources: BlockRenderSources;
  readonly #pieces: BlockPieces;
  readonly #changes: BlockRenderChanges;
  readonly #entries = new Map<number, BlockPreviewEntry>();

  constructor(
    sources: BlockRenderSources
  ) {
    this.#sources = sources;
    this.#pieces = sources.createPieces();
    this.#changes = sources.watchChanges();
  }

  entry(
    block: ResolvedBlockDefinition
  ): BlockPreviewEntry {
    const existing = this.#entries.get(block.id);
    if (existing?.block === block) {
      return existing;
    }
    if (existing !== undefined) {
      this.#remove(existing);
    }

    const created = this.#create(block);
    this.#entries.set(block.id, created);

    return created;
  }

  sync(
    blocks: Iterable<ResolvedBlockDefinition>
  ): void {
    const kept = new Set<number>();
    for (const block of blocks) {
      this.entry(block);
      kept.add(block.id);
    }
    for (const [id, entry] of this.#entries) {
      if (!kept.has(id)) {
        this.#remove(entry);
        this.#entries.delete(id);
      }
    }
  }

  entries(): IterableIterator<BlockPreviewEntry> {
    return this.#entries.values();
  }

  * meshes(): IterableIterator<THREE.Mesh> {
    for (const entry of this.#entries.values()) {
      yield entry.mesh;
    }
  }

  refresh(): boolean {
    const changes = this.#changes.poll();
    if (changes.size === 0) {
      return false;
    }

    let rebuilt = false;
    for (const entry of this.#entries.values()) {
      const stale = changes.has("atlases") ||
        (changes.has("materialGroups") && entry.block.materialGroup !== undefined) ||
        this.#findEmptySlots(entry.block) !== entry.emptySlots;
      if (stale) {
        this.#remove(entry);
        this.#entries.set(entry.block.id, this.#create(entry.block));
        rebuilt = true;
      }
    }

    return rebuilt;
  }

  dispose(): void {
    for (const entry of this.#entries.values()) {
      this.#remove(entry);
    }
    this.#entries.clear();
  }

  #create(
    block: ResolvedBlockDefinition
  ): BlockPreviewEntry {
    const mesh = buildBlockPreviewMesh(
      block,
      this.#pieces,
      this.#sources.materialGroups
    );

    return {
      block,
      mesh,
      emptySlots: this.#findEmptySlots(block)
    };
  }

  #findEmptySlots(
    block: ResolvedBlockDefinition
  ): string {
    return this.#pieces.findEmptySlots(block).join(",");
  }

  #remove(
    entry: BlockPreviewEntry
  ): void {
    disposeObject3D(entry.mesh);
  }
}
