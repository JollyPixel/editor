// Import Third-party Dependencies
import {
  CommandDocument,
  type CommandChange
} from "@jolly-pixel/history";
import {
  ChunkCoord,
  ChunkPlacement,
  DEFAULT_MATERIAL_PROPERTIES,
  DEFAULT_POI_PROPERTIES,
  encodeHeightBytes,
  loadTerrainSnapshot,
  resampleHeights,
  TerrainModel,
  terrainSnapshot,
  TerrainStream,
  type ChannelPatches,
  type ChunkChannel,
  type ChunkContents,
  type ChunkRect,
  type ChunkTier,
  type HeightRaster,
  type ImportRefusal,
  type PointOfInterestChanges,
  type PointOfInterestProperties,
  type SplatRaster,
  type TerrainCliff,
  type TerrainManifest,
  type TerrainMaterialChanges,
  type TerrainMaterialProperties,
  type TerrainMaterialsReader,
  type TerrainModelReader,
  type TerrainPointsOfInterestReader,
  type TerrainReader,
  type TerrainTextureSize
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { isPoiCommand } from "./command/poiCommands.ts";
import { terrainCommandSpec } from "./command/terrainCommands.ts";
import { TILE_COMMANDS } from "./command/TileCommands.ts";
import {
  restoreImages,
  type TerrainImage
} from "./TerrainImage.ts";
import {
  TerrainImport,
  type PairedCommands
} from "./TerrainImport.ts";
import type { TerrainCommand } from "./types.ts";

export type TerrainChange = CommandChange<TerrainCommand, TerrainImage>;

export class TerrainDocument extends CommandDocument<
  TerrainCommand,
  TerrainManifest,
  TerrainImage
> implements TerrainModelReader {
  readonly terrain: TerrainReader;
  readonly materials: TerrainMaterialsReader;
  readonly pointsOfInterest: TerrainPointsOfInterestReader;
  readonly stream: TerrainStream;

  #paired: WeakMap<TerrainCommand, readonly TerrainCommand[]>;

  constructor() {
    const model = new TerrainModel();
    const stream = new TerrainStream(model.terrain, model.pointsOfInterest);
    const paired = new WeakMap<TerrainCommand, readonly TerrainCommand[]>();
    super({
      accepts: (command) => terrainCommandSpec(command).accepts(model, command),
      placeable: (command) => command,
      apply: (command) => terrainCommandSpec(command).apply(
        model,
        command,
        (coord) => stream.wants(coord)
      ),
      load: (snapshot) => loadTerrainSnapshot(model, snapshot),
      captureImage: (command) => {
        return {
          chunks: [],
          materials: [],
          textureSize: null,
          cliff: null,
          pointsOfInterest: [],
          ...terrainCommandSpec(command).image(model, command)
        };
      },
      invert: (command) => [
        ...paired.get(command) ?? terrainCommandSpec(command).invert(model, command)
      ],
      restored: (images) => restoreImages(terrainSnapshot(model), images)
    });
    this.#paired = paired;
    this.terrain = model.terrain;
    this.materials = model.materials;
    this.pointsOfInterest = model.pointsOfInterest;
    this.stream = stream;
    this.on("change", ({ command }) => {
      if (command.action === "chunk-added" || command.action === "chunk-removed" || isPoiCommand(command)) {
        stream.refresh();
      }
    });
    this.on("reset", () => stream.refresh());
  }

  addMaterial(
    properties: Partial<TerrainMaterialProperties> = {}
  ): string | null {
    const slot = this.materials.freeSlot();
    if (slot === null) {
      return null;
    }

    const id = crypto.randomUUID();
    const committed = this.commit({
      action: "material-added",
      material: {
        ...DEFAULT_MATERIAL_PROPERTIES,
        ...properties,
        id,
        slot
      }
    });

    return committed ? id : null;
  }

  updateMaterial(
    id: string,
    changes: TerrainMaterialChanges
  ): boolean {
    return this.commit({ action: "material-updated", id, changes });
  }

  removeMaterial(
    id: string
  ): boolean {
    return this.commit({ action: "material-removed", id });
  }

  changeTextureSize(
    size: TerrainTextureSize
  ): boolean {
    return this.commit({ action: "texture-size-changed", size });
  }

  changeCliff(
    cliff: TerrainCliff
  ): boolean {
    return this.commit({ action: "cliff-changed", cliff: { ...cliff } });
  }

  addPointOfInterest(
    properties: Partial<PointOfInterestProperties> = {}
  ): string | null {
    const id = crypto.randomUUID();
    const committed = this.commit({
      action: "poi-added",
      poi: { ...DEFAULT_POI_PROPERTIES, ...properties, id }
    });

    return committed ? id : null;
  }

  updatePointOfInterest(
    id: string,
    changes: PointOfInterestChanges
  ): boolean {
    return this.commit({ action: "poi-updated", id, changes });
  }

  removePointOfInterest(
    id: string
  ): boolean {
    return this.commit({ action: "poi-removed", id });
  }

  canAddChunk(
    x: number,
    z: number
  ): boolean {
    return new ChunkPlacement(this.terrain).canAdd(new ChunkCoord(x, z));
  }

  canRemoveChunk(
    x: number,
    z: number
  ): boolean {
    return new ChunkPlacement(this.terrain).canRemove(new ChunkCoord(x, z));
  }

  addChunk(
    x: number,
    z: number
  ): boolean {
    return this.canAddChunk(x, z) && this.commit({
      action: "chunk-added",
      x,
      z,
      heights: encodeHeightBytes(this.terrain.seedHeights(new ChunkCoord(x, z)))
    });
  }

  removeChunk(
    x: number,
    z: number
  ): boolean {
    return this.commit({ action: "chunk-removed", x, z });
  }

  changeTier(
    x: number,
    z: number,
    tier: ChunkTier
  ): boolean {
    const coord = new ChunkCoord(x, z);
    const chunk = this.terrain.chunk(coord);
    if (chunk === undefined || chunk.tier === tier) {
      return false;
    }

    const holes = chunk.holes.resample(tier).copy();

    return this.commit({
      action: "tier-changed",
      x,
      z,
      tier,
      heights: encodeHeightBytes(resampleHeights(this.terrain, coord, tier)),
      ...(holes.some((byte) => byte !== 0) ? { holes } : {})
    });
  }

  patch<TName extends ChunkChannel>(
    channel: TName,
    patches: Iterable<ChannelPatches[TName]>
  ): boolean {
    const commands = TILE_COMMANDS[channel];
    const tiles = [...patches]
      .filter(({ tile }) => this.terrain.has(tile.chunk))
      .map((patch) => commands.encode(patch));
    let committed = false;
    for (const command of commands.batches(tiles)) {
      committed = this.commit(command) || committed;
    }

    return committed;
  }

  importRefusal(
    rect: ChunkRect
  ): ImportRefusal | null {
    return new ChunkPlacement(this.terrain).importRefusal(rect);
  }

  importHeights(
    raster: HeightRaster,
    before: readonly ChunkContents[]
  ): boolean {
    return this.#commitPlan(
      TerrainImport.from(this.terrain, raster.rect, before)?.heights(raster)
    );
  }

  importSplat(
    raster: SplatRaster,
    before: readonly ChunkContents[]
  ): boolean {
    return this.#commitPlan(
      TerrainImport.from(this.terrain, raster.rect, before)?.splat(raster)
    );
  }

  isPaired(
    command: TerrainCommand
  ): boolean {
    return this.#paired.has(command);
  }

  #commitPlan(
    plan: readonly PairedCommands[] | null | undefined
  ): boolean {
    let committed = false;
    for (const { forward, backward } of plan ?? []) {
      this.#pair(forward, backward);
      this.#pair(backward, forward);
      for (const command of forward) {
        committed = this.commit(command) || committed;
      }
    }

    return committed;
  }

  #pair(
    commands: readonly TerrainCommand[],
    inverse: readonly TerrainCommand[]
  ): void {
    for (const [index, command] of commands.entries()) {
      this.#paired.set(command, index === 0 ? inverse : []);
    }
  }
}
