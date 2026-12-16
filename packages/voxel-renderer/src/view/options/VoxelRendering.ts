// Import Internal Dependencies
import type { FaceRangeRecords } from "../meshing/pulling/FaceRangeRecords.ts";
import type { ChunkMeshStore } from "../chunks/ChunkMeshStore.ts";
import type { RegionLayout } from "../chunks/RegionLayout.ts";
import type {
  ChunkMaterialCache,
  MaterialCustomizerFn
} from "../shading/ChunkMaterialCache.ts";

export type TileMinification =
  | "average"
  | "nearest";

export interface VoxelRenderingOptions {
  singleDrawMaxFaces?: number;
  regions?: RegionLayout;

  /**
   * Chunk material type.
   * @default "lambert"
   */
  material?: "lambert" | "standard";

  /**
   * Called once for each new material with its blockset ID and surface;
   * `surface.materialGroup` tells grouped blocks apart. Chunk vertices are
   * pulled in the vertex shader, so the material's `positionNode` must stay
   * untouched and `map` is null.
   */
  customizer?: MaterialCustomizerFn;

  /**
   * Alpha-test cutoff; 0 disables fragment discards.
   * @default 0.1
   */
  alphaTest?: number;

  /**
   * Mask blocks write their texel coverage as MSAA sample coverage.
   * Needs a multisampled target and an opaque canvas.
   * @default false
   */
  alphaToCoverage?: boolean;

  /**
   * How atlas tiles are drawn once a screen pixel covers several texels.
   * `"average"` box-filters the texels each pixel covers, which stops the
   * moire and shimmer that `"nearest"` shows far away.
   *
   * Needs readable atlas pixels (a 2D canvas, same-origin images); falls back to `"nearest"` otherwise.
   * @default "average"
   */
  tileMinification?: TileMinification;
}

export interface VoxelRenderingContext {
  materials: ChunkMaterialCache;
  records: Pick<FaceRangeRecords, "singleDrawMaxFaces">;
  meshes: ChunkMeshStore;
  requestFrame: () => void;
  remesh: (source: string) => void;
}

export class VoxelRendering {
  #context: VoxelRenderingContext;

  constructor(
    context: VoxelRenderingContext,
    options: VoxelRenderingOptions = {}
  ) {
    const {
      singleDrawMaxFaces = 0,
      regions = "off",
      tileMinification = "average",
      alphaToCoverage = false
    } = options;

    this.#context = context;
    context.records.singleDrawMaxFaces = singleDrawMaxFaces;

    this.regions = regions;
    this.tileMinification = tileMinification;
    this.alphaToCoverage = alphaToCoverage;
  }

  get singleDrawMaxFaces(): number {
    return this.#context.records.singleDrawMaxFaces;
  }

  set singleDrawMaxFaces(
    value: number
  ) {
    const { records, requestFrame } = this.#context;
    const previous = records.singleDrawMaxFaces;

    records.singleDrawMaxFaces = value;
    if (records.singleDrawMaxFaces !== previous) {
      requestFrame();
    }
  }

  get regions(): RegionLayout {
    return this.#context.meshes.regions.layout;
  }

  set regions(
    value: RegionLayout
  ) {
    if (value === this.regions) {
      return;
    }

    const { meshes, requestFrame } = this.#context;
    meshes.regions.configure(value, meshes.entries());
    requestFrame();
  }

  get tileMinification(): TileMinification {
    return this.#context.materials.tileAveraging ? "average" : "nearest";
  }

  set tileMinification(
    value: TileMinification
  ) {
    const { materials, remesh } = this.#context;
    const averaging = value === "average";
    if (averaging === materials.tileAveraging) {
      return;
    }

    materials.tileAveraging = averaging;
    materials.invalidate();
    remesh("tileMinification");
  }

  get alphaToCoverage(): boolean {
    return this.#context.materials.alphaToCoverage;
  }

  set alphaToCoverage(
    value: boolean
  ) {
    const { materials, remesh } = this.#context;
    if (value === materials.alphaToCoverage) {
      return;
    }

    materials.alphaToCoverage = value;
    materials.invalidate();
    remesh("alphaToCoverage");
  }
}
