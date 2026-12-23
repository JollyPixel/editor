// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/math";
import * as THREE from "three";
import type { MeshStandardNodeMaterial } from "three/webgpu";

// Import Internal Dependencies
import type {
  MaterialMap,
  MaterialSurface
} from "../model/TerrainMaterials.ts";
import {
  CHUNK_SAMPLES,
  type ChunkCoord
} from "../terrain/grid/ChunkCoord.ts";
import { MAX_LOADED_CHUNKS } from "../terrain/ChunkPlacement.ts";
import { chunkHeightRange } from "../terrain/surface/chunkHeightRange.ts";
import { raycastTerrain } from "../terrain/surface/raycast.ts";
import type { ChunkChannel } from "../terrain/channel/TerrainChannel.ts";
import type { TerrainReader } from "../terrain/Terrain.ts";
import type { TerrainChanges } from "../terrain/TerrainEvents.ts";
import type { TileCoord } from "../terrain/grid/TileCoord.ts";
import {
  LodRanges,
  NODE_RESOLUTION
} from "./lod/LodRanges.ts";
import type { LodFocusArea } from "./lod/LodFocus.ts";
import {
  QuadtreeSelection,
  type SelectedNode
} from "./lod/QuadtreeSelection.ts";
import { buildGridMesh } from "./mesh/buildGridMesh.ts";
import {
  NodeBatch,
  type DrawnNode
} from "./mesh/NodeBatch.ts";
import { NodeSwaps } from "./mesh/NodeSwaps.ts";
import {
  createTerrainShading,
  DEFAULT_WALKABLE_SLOPE,
  MAX_WALKABLE_SLOPE,
  type CliffSurface,
  type TerrainOverlay,
  type TerrainShading
} from "./shading/terrainNodes.ts";
import { ChunkFades } from "./textures/ChunkFades.ts";
import { ChunkTextureStore } from "./textures/ChunkTextureStore.ts";
import {
  MaterialTextureStore,
  type MaterialImage,
  type TextureCopier
} from "./textures/MaterialTextureStore.ts";

export interface TerrainViewOptions {
  ranges?: LodRanges;
  /**
   * Edits of the terrain to follow. Without it, the view draws the terrain as
   * it was when the view was created.
   */
  changes?: TerrainChanges;
  /**
   * Called when the view changes without the camera moving, for renderers
   * that draw on demand.
   */
  requestFrame?: () => void;
  /**
   * Copies material images into the material texture arrays on the GPU.
   * Without it, the view draws every material in its fallback colour.
   */
  textureCopier?: TextureCopier;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /**
   * Most chunks the view draws loaded at once, one texture layer each; it
   * cannot exceed the device's texture array layers.
   * @default MAX_LOADED_CHUNKS
   */
  chunkCapacity?: number;
}

export class TerrainView {
  readonly root = new THREE.Group();
  readonly selection: QuadtreeSelection;
  readonly material: MeshStandardNodeMaterial;
  readonly bounds = new THREE.Box3();
  readonly eye = new THREE.Vector3();

  #terrain: TerrainReader;
  #requestFrame: () => void;
  #shading: TerrainShading;
  #overlay: TerrainOverlay = "none";
  #revealHoles = false;
  #revealChunks = false;
  #wireframe = false;
  #walkableSlope = DEFAULT_WALKABLE_SLOPE;
  #cliff: CliffSurface | null = null;
  #highlightedMaterial: number | null = null;
  #textures: ChunkTextureStore;
  #fades: ChunkFades;
  #materials: MaterialTextureStore;
  #nodes: NodeBatch;
  #quarters: NodeBatch;
  #frustum = new THREE.Frustum();
  #projection = new THREE.Matrix4();
  #worldToLocal = new THREE.Matrix4();
  #box = new THREE.Box3();
  #boundsChanged = true;
  #castShadow: boolean;
  #unsubscribe: (() => void)[];
  #chunkCapacity: number;
  #selected: SelectedNode[] = [];
  #swaps = new NodeSwaps();
  #stale = true;
  #selectedFrom = new THREE.Vector3();
  #selectedThrough = new THREE.Matrix4();
  #selectedAll = false;

  constructor(
    terrain: TerrainReader,
    options: TerrainViewOptions = {}
  ) {
    const {
      ranges = new LodRanges(),
      changes,
      requestFrame = () => undefined,
      textureCopier = null,
      chunkCapacity = MAX_LOADED_CHUNKS,
      castShadow = false,
      receiveShadow = false
    } = options;
    this.#terrain = terrain;
    this.#requestFrame = requestFrame;
    this.#chunkCapacity = chunkCapacity;
    this.selection = new QuadtreeSelection(terrain, ranges);
    this.#textures = new ChunkTextureStore(terrain, {
      replaced: (tier, arrays) => this.#shading.refinedArrays(tier, arrays),
      capacity: chunkCapacity
    });
    this.#fades = new ChunkFades(this.#textures);
    this.#materials = new MaterialTextureStore({
      copier: textureCopier,
      replaced: (arrays) => this.#shading.materialArrays(arrays)
    });
    this.#shading = createTerrainShading({
      heights: this.#textures.heights,
      splat: this.#textures.splat,
      holes: this.#textures.holes,
      refined: {
        2: this.#textures.refinedArrays(2),
        4: this.#textures.refinedArrays(4)
      },
      lookup: this.#textures.lookup,
      overview: this.#textures.overview,
      fades: this.#textures.fades,
      materialSlots: this.#materials.slots,
      materialArrays: this.#materials.arrays
    });
    this.material = this.#shading.material;
    this.#nodes = new NodeBatch(buildGridMesh(NODE_RESOLUTION), this.material);
    this.#quarters = new NodeBatch(buildGridMesh(NODE_RESOLUTION / 2), this.material);
    this.root.name = "TerrainView";
    this.root.add(this.#nodes.mesh, this.#quarters.mesh);
    this.#nodes.mesh.geometry.boundingBox = this.bounds;
    this.#quarters.mesh.geometry.boundingBox = this.bounds;
    this.#nodes.mesh.raycast = (raycaster, hits) => this.#raycast(raycaster, hits);
    this.#quarters.mesh.raycast = () => undefined;
    this.#castShadow = castShadow;
    this.castShadow = castShadow;
    this.receiveShadow = receiveShadow;
    this.#reset();
    this.#unsubscribe = changes === undefined ?
      [] :
      [
        changes.subscribe("chunkAdded", (coord) => this.#chunkAdded(coord)),
        changes.subscribe("chunkRemoved", (coord) => this.#chunkRemoved(coord)),
        changes.subscribe("tilesChanged", (channel, tiles) => this.#tilesChanged(channel, tiles)),
        changes.subscribe("overviewChanged", (coords) => this.#overviewChanged(coords)),
        changes.subscribe("reset", () => this.#reset())
      ];
  }

  get castShadow(): boolean {
    return this.#castShadow;
  }

  set castShadow(
    enabled: boolean
  ) {
    this.#castShadow = enabled;
    this.#nodes.mesh.castShadow = enabled;
    this.#quarters.mesh.castShadow = enabled;
    this.#stale = true;
    this.#requestFrame();
  }

  get receiveShadow(): boolean {
    return this.#nodes.mesh.receiveShadow;
  }

  set receiveShadow(
    enabled: boolean
  ) {
    this.#nodes.mesh.receiveShadow = enabled;
    this.#quarters.mesh.receiveShadow = enabled;
    this.#requestFrame();
  }

  get overlay(): TerrainOverlay {
    return this.#overlay;
  }

  set overlay(
    mode: TerrainOverlay
  ) {
    this.#overlay = mode;
    this.#shading.overlay(mode);
    this.#requestFrame();
  }

  get chunkCapacity(): number {
    return this.#chunkCapacity;
  }

  get lodRanges(): LodRanges {
    return this.selection.ranges;
  }

  set lodRanges(
    ranges: LodRanges
  ) {
    this.selection.ranges = ranges;
    this.#stale = true;
    this.#requestFrame();
  }

  get revealHoles(): boolean {
    return this.#revealHoles;
  }

  set revealHoles(
    revealed: boolean
  ) {
    this.#revealHoles = revealed;
    this.#shading.revealHoles(revealed);
    this.#requestFrame();
  }

  get revealChunks(): boolean {
    return this.#revealChunks;
  }

  set revealChunks(
    revealed: boolean
  ) {
    this.#revealChunks = revealed;
    this.#shading.revealChunks(revealed);
    this.#requestFrame();
  }

  get wireframe(): boolean {
    return this.#wireframe;
  }

  set wireframe(
    shown: boolean
  ) {
    this.#wireframe = shown;
    this.#shading.wireframe(shown);
    this.#requestFrame();
  }

  get highlightedMaterial(): number | null {
    return this.#highlightedMaterial;
  }

  set highlightedMaterial(
    slot: number | null
  ) {
    this.#highlightedMaterial = slot;
    this.#shading.highlightSlot(slot);
    this.#requestFrame();
  }

  focusOn(
    areas: Iterable<LodFocusArea>
  ): void {
    this.selection.focusOn(areas);
    this.#stale = true;
    this.#requestFrame();
  }

  highlightChunks(
    coords: Iterable<ChunkCoord>
  ): void {
    this.#textures.highlight(coords);
    this.#requestFrame();
  }

  get walkableSlope(): number {
    return this.#walkableSlope;
  }

  set walkableSlope(
    degrees: number
  ) {
    this.#walkableSlope = Number.isFinite(degrees) ?
      clamp(degrees, 0, MAX_WALKABLE_SLOPE) :
      DEFAULT_WALKABLE_SLOPE;
    this.#shading.walkableSlope(this.#walkableSlope);
    this.#requestFrame();
  }

  get cliff(): CliffSurface | null {
    return this.#cliff === null ? null : { ...this.#cliff };
  }

  set cliff(
    cliff: Readonly<CliffSurface> | null
  ) {
    this.#cliff = cliff === null ? null : { slot: cliff.slot, angle: cliff.angle };
    this.#shading.cliff(this.#cliff);
    this.#requestFrame();
  }

  get materialTextureSize(): number {
    return this.#materials.size;
  }

  set materialTextureSize(
    size: number
  ) {
    this.#materials.resize(size);
    this.#requestFrame();
  }

  materialChanged(
    slot: number,
    surface: MaterialSurface
  ): void {
    this.#materials.materialChanged(slot, surface);
    this.#requestFrame();
  }

  materialRemoved(
    slot: number
  ): void {
    this.#materials.materialRemoved(slot);
    this.#requestFrame();
  }

  writeMaterialMap(
    slot: number,
    map: MaterialMap,
    image: MaterialImage | null
  ): void {
    this.#materials.writeMap(slot, map, image);
    this.#requestFrame();
  }

  update(
    camera: THREE.Camera | null
  ): readonly SelectedNode[] {
    if (this.#boundsChanged) {
      this.#measureBounds();
    }
    this.#lookThrough(camera);
    const keepAll = camera === null || this.#castShadow;
    const now = performance.now();
    const moved = this.#stale ||
      keepAll !== this.#selectedAll ||
      !this.eye.equals(this.#selectedFrom) ||
      (!keepAll && !this.#projection.equals(this.#selectedThrough));
    if (moved) {
      this.#select(keepAll, now);
    }
    if (moved || this.#swaps.active) {
      this.#draw(this.#swaps.advance(now));
    }
    this.#fades.advance(now);
    if (this.#swaps.active || this.#fades.active) {
      this.#requestFrame();
    }

    return this.#selected;
  }

  #select(
    keepAll: boolean,
    now: number
  ): void {
    const selected = this.selection.select(this.eye, {
      visible: (bounds) => {
        if (keepAll) {
          return true;
        }

        this.#box.min.set(bounds.min.x, bounds.min.y, bounds.min.z);
        this.#box.max.set(bounds.max.x, bounds.max.y, bounds.max.z);

        return this.#frustum.intersectsBox(this.#box);
      }
    });
    this.#swaps.select(selected, now);
    this.#shading.lodEye(this.eye);
    this.#selected = selected;
    this.#selectedFrom.copy(this.eye);
    this.#selectedThrough.copy(this.#projection);
    this.#selectedAll = keepAll;
    this.#stale = false;
  }

  #draw(
    drawn: readonly DrawnNode[]
  ): void {
    const { ranges } = this.selection;
    this.#nodes.write(drawn.filter(({ node }) => !isQuarter(node, ranges)), ranges);
    this.#quarters.write(drawn.filter(({ node }) => isQuarter(node, ranges)), ranges);
  }

  chunkFade(
    coord: ChunkCoord
  ): number {
    return this.#textures.chunkFade(coord);
  }

  dispose(): void {
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
    this.#nodes.dispose();
    this.#quarters.dispose();
    this.material.dispose();
    this.#textures.dispose();
    this.#materials.dispose();
  }

  #chunkAdded(
    coord: ChunkCoord
  ): void {
    this.#textures.chunkAdded(coord);
    this.#fades.start(coord, performance.now());
    this.#surfaceChanged([coord]);
  }

  #chunkRemoved(
    coord: ChunkCoord
  ): void {
    this.#textures.chunkRemoved(coord);
    this.#fades.finish(coord);
    this.#surfaceChanged([coord]);
  }

  #tilesChanged(
    channel: ChunkChannel,
    tiles: readonly TileCoord[]
  ): void {
    switch (channel) {
      case "heights":
        this.#textures.tilesChanged(tiles);
        this.#surfaceChanged(new Map(tiles.map(({ chunk }) => [chunk.key, chunk])).values());
        break;
      case "splat":
        this.#textures.splatChanged(tiles);
        this.#requestFrame();
        break;
      case "holes":
        this.#textures.holesChanged(tiles);
        this.#requestFrame();
        break;
    }
  }

  #overviewChanged(
    coords: readonly ChunkCoord[]
  ): void {
    this.#textures.overviewChanged(coords);
    this.#surfaceChanged(coords);
  }

  #surfaceChanged(
    coords: Iterable<ChunkCoord>
  ): void {
    this.selection.invalidate(coords);
    this.#boundsChanged = true;
    this.#stale = true;
    this.#requestFrame();
  }

  #reset(): void {
    this.selection.invalidate();
    this.#swaps.clear();
    this.#stale = true;
    this.#fades.clear();
    this.#textures.clear();
    for (const { coord } of this.#terrain.chunks()) {
      this.#textures.chunkAdded(coord);
    }
    this.#textures.overviewChanged(
      [...this.#terrain.overview.coords()].filter((coord) => !this.#terrain.has(coord))
    );
    this.#measureBounds();
    this.#requestFrame();
  }

  #lookThrough(
    camera: THREE.Camera | null
  ): void {
    if (camera === null) {
      this.bounds.getCenter(this.eye);
    }
    else {
      camera.updateMatrixWorld();
      this.root.updateWorldMatrix(true, false);
      this.#projection
        .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        .multiply(this.root.matrixWorld);
      this.#frustum.setFromProjectionMatrix(this.#projection);
      this.eye
        .setFromMatrixPosition(camera.matrixWorld)
        .applyMatrix4(this.#worldToLocal.copy(this.root.matrixWorld).invert());
    }
  }

  #measureBounds(): void {
    this.bounds.makeEmpty();
    for (const coord of this.#terrain.overview.coords()) {
      const range = chunkHeightRange(this.#terrain, coord);
      if (range !== null) {
        const { x, z } = coord.originSample;
        this.#box.min.set(x, range.min, z);
        this.#box.max.set(x + CHUNK_SAMPLES, range.max, z + CHUNK_SAMPLES);
        this.bounds.union(this.#box);
      }
    }
    this.#boundsChanged = false;
  }

  #raycast(
    raycaster: THREE.Raycaster,
    hits: THREE.Intersection[]
  ): void {
    const { matrixWorld } = this.root;
    const { origin, direction } = raycaster.ray
      .clone()
      .applyMatrix4(this.#worldToLocal.copy(matrixWorld).invert());
    const hit = raycastTerrain(this.#terrain, { origin, direction });
    if (hit === null) {
      return;
    }

    const point = new THREE.Vector3().copy(hit.point).applyMatrix4(matrixWorld);
    const distance = raycaster.ray.origin.distanceTo(point);
    if (distance >= raycaster.near && distance <= raycaster.far) {
      hits.push({
        distance,
        point,
        normal: new THREE.Vector3().copy(hit.normal),
        object: this.#nodes.mesh.visible ? this.#nodes.mesh : this.#quarters.mesh
      });
    }
  }
}

function isQuarter(
  node: SelectedNode,
  ranges: LodRanges
): boolean {
  return node.size < ranges.nodeSize(node.level);
}
