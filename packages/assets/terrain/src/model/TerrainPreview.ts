// Import Third-party Dependencies
import {
  ChunkCoord,
  Terrain,
  TERRAIN_CHANNELS,
  TileCoord,
  type ChannelPatch,
  type ChannelPatches,
  type ChunkChannel,
  type TerrainChannel,
  type TerrainEvents,
  type TerrainReader,
  type TileKey,
  type TilePatch
} from "@jolly-pixel/terrain.renderer";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  isTilePatchCommand,
  patchedTiles,
  tileCommands
} from "./command/TileCommands.ts";
import {
  PreviewLayer,
  type PreviewTile
} from "./PreviewLayer.ts";
import type {
  TerrainChange,
  TerrainDocument
} from "./TerrainDocument.ts";

export type TerrainPreviewEvents = TerrainEvents & {
  strokeWritten: (patches: readonly ChannelPatch[]) => void;
  strokeSettled: (tiles: readonly TileCoord[]) => void;
};

export interface TerrainStroke<TName extends ChunkChannel = ChunkChannel> {
  readonly terrain: TerrainReader;
  readonly ended: boolean;
  write(patches: Iterable<ChannelPatches[TName]>): void;
  commit(): boolean;
  end(): boolean;
  cancel(): void;
}

interface ActiveStroke {
  readonly layer: PreviewLayer;
  readonly terrain: Terrain;
}

interface StrokeControls<TName extends ChunkChannel> {
  readonly active: () => boolean;
  readonly write: (patches: Iterable<ChannelPatches[TName]>) => void;
  readonly commit: () => boolean;
  readonly finish: (commit: boolean) => boolean;
}

export class TerrainPreview extends Emitter<TerrainPreviewEvents> {
  readonly terrain: TerrainReader;

  #document: TerrainDocument;
  #displayed = new Terrain();
  #peers = new Map<string, PreviewLayer<"heights">>();
  #stroke: ActiveStroke | null = null;
  #writes = 0;
  #disposed = false;
  #unsubscribe: (() => void)[];

  constructor(
    document: TerrainDocument
  ) {
    super();

    this.terrain = this.#displayed;
    this.#document = document;
    this.#mirror(this.#displayed);
    const { stream } = document;
    this.#unsubscribe = [
      document.subscribe("change", (change) => this.#changed(change)),
      document.subscribe("reset", () => this.#reset()),
      stream.subscribe("chunkAdded", (coord) => this.#chunkLoaded(coord)),
      stream.subscribe("chunkRemoved", (coord) => this.#chunkUnloaded(coord)),
      stream.subscribe("tilesChanged", (name, tiles) => this.#refresh(TERRAIN_CHANNELS[name], tiles))
    ];
  }

  write(
    peerId: string,
    patches: Iterable<TilePatch>
  ): void {
    if (this.#disposed) {
      return;
    }

    const layer = this.#peers.get(peerId) ?? new PreviewLayer(TERRAIN_CHANNELS.heights);
    this.#write(layer, patches);
    if (layer.size > 0) {
      this.#peers.set(peerId, layer);
    }
  }

  drop(
    peerId: string
  ): void {
    const layer = this.#peers.get(peerId);
    if (!this.#disposed && layer !== undefined) {
      this.#peers.delete(peerId);
      this.#refresh(layer.channel, layer.take().map(({ tile }) => tile));
    }
  }

  beginStroke<TName extends ChunkChannel>(
    channel: TName
  ): TerrainStroke<TName> {
    if (this.#stroke !== null) {
      throw new Error("A local stroke is already in progress: end or cancel it first.");
    }

    const layer = new PreviewLayer<TName>(TERRAIN_CHANNELS[channel]);
    const terrain = channel === "heights" ? new Terrain() : this.#displayed;
    if (terrain !== this.#displayed) {
      this.#mirror(terrain);
    }
    const stroke: ActiveStroke = { layer, terrain };
    if (!this.#disposed) {
      this.#stroke = stroke;
    }

    return new LocalStroke<TName>(terrain, {
      active: () => this.#stroke === stroke,
      write: (patches) => {
        if (this.#stroke === stroke) {
          const written = this.#write(layer, patches);
          if (written.length > 0) {
            this.emit("strokeWritten", written);
          }
        }
      },
      commit: () => this.#stroke === stroke && this.#commit(stroke),
      finish: (commit) => this.#stroke === stroke && this.#finish(stroke, commit)
    });
  }

  dispose(): void {
    if (this.#disposed) {
      return;
    }

    if (this.#stroke !== null) {
      this.#finish(this.#stroke, true);
    }
    this.#disposed = true;
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
    this.#peers.clear();
    this.removeAllListeners();
  }

  #changed(
    { command }: TerrainChange
  ): void {
    if (isTilePatchCommand(command)) {
      this.#tilesConfirmed(tileCommands(command).channel, patchedTiles(command));
      if (command.action === "heights-patched") {
        const { terrain } = this.#document;
        this.#overviewChanged((command.overviews ?? [])
          .map(({ x, z }) => new ChunkCoord(x, z))
          .filter((coord) => !terrain.has(coord) && terrain.knows(coord)));
      }

      return;
    }

    switch (command.action) {
      case "chunk-added": {
        const coord = new ChunkCoord(command.x, command.z);
        if (this.#document.terrain.has(coord)) {
          this.#chunkLoaded(coord);
        }
        else {
          this.#overviewChanged([coord]);
        }
        break;
      }
      case "chunk-removed": {
        const coord = new ChunkCoord(command.x, command.z);
        const settled = this.#forget(({ chunk }) => chunk.equals(coord));
        for (const terrain of this.#terrains()) {
          terrain.removeChunk(coord);
        }
        this.#strokeSettled(settled);
        this.emit("chunkRemoved", coord);
        break;
      }
      case "tier-changed":
        this.#chunkLoaded(new ChunkCoord(command.x, command.z));
        break;
    }
  }

  #tilesConfirmed(
    channel: TerrainChannel,
    tiles: readonly TileCoord[]
  ): void {
    const keys = new Set(tiles.map(({ key }) => key));
    const settled = this.#forget(({ key }, layer) => layer.channel === channel && keys.has(key));
    if (this.#stroke?.layer.channel === channel) {
      this.#confirmStroke(this.#stroke, tiles);
    }
    this.#refresh(channel, tiles);
    this.#strokeSettled(settled);
    if (channel.inOverview) {
      const { terrain } = this.#document;
      const unloaded = new Map(
        tiles
          .filter(({ chunk }) => !terrain.has(chunk) && terrain.knows(chunk))
          .map(({ chunk }) => [chunk.key, chunk])
      );
      this.#overviewChanged([...unloaded.values()]);
    }
  }

  #chunkLoaded(
    coord: ChunkCoord
  ): void {
    const { terrain: confirmed } = this.#document;
    const chunk = confirmed.chunk(coord);
    if (chunk === undefined) {
      return;
    }

    const wasLoaded = this.#displayed.has(coord);
    const outdated = this.#forget(
      (tile, { channel }) => tile.chunk.equals(coord) && !fits(confirmed, channel, tile)
    );
    const contents = chunk.contents();
    for (const terrain of this.#terrains()) {
      terrain.removeChunk(coord);
      terrain.addChunk(coord, contents);
    }
    this.#replay((tile) => tile.chunk.equals(coord));
    this.#strokeSettled(outdated);
    if (wasLoaded) {
      this.emit("tilesChanged", "heights", TileCoord.all(coord));
    }
    else {
      this.emit("chunkAdded", coord);
    }
  }

  #chunkUnloaded(
    coord: ChunkCoord
  ): void {
    const settled = this.#forget(({ chunk }) => chunk.equals(coord));
    const { overview } = this.#document.terrain;
    const samples = overview.samples(coord);
    for (const terrain of this.#terrains()) {
      terrain.removeChunk(coord);
      if (samples !== undefined) {
        terrain.addUnloadedChunk(coord, samples, overview.materials(coord), overview.detail(coord));
      }
    }
    this.#strokeSettled(settled);
    this.emit("chunkRemoved", coord);
  }

  #reset(): void {
    const { terrain: confirmed } = this.#document;
    const settled = this.#forget((tile, { channel }) => !fits(confirmed, channel, tile));
    for (const terrain of this.#terrains()) {
      this.#mirror(terrain);
    }
    this.#replay(() => true);
    this.#strokeSettled(settled);
    this.emit("reset");
  }

  #overviewChanged(
    coords: readonly ChunkCoord[]
  ): void {
    if (coords.length === 0) {
      return;
    }

    const { overview } = this.#document.terrain;
    for (const coord of coords) {
      const samples = overview.samples(coord);
      if (samples === undefined) {
        continue;
      }

      for (const terrain of this.#terrains()) {
        terrain.removeChunk(coord);
        terrain.addUnloadedChunk(coord, samples, overview.materials(coord), overview.detail(coord));
      }
    }
    this.emit("overviewChanged", coords);
  }

  #terrains(): Set<Terrain> {
    return new Set(this.#stroke === null ? [this.#displayed] : [this.#displayed, this.#stroke.terrain]);
  }

  #layers(): PreviewLayer[] {
    return this.#stroke === null ?
      [...this.#peers.values()] :
      [...this.#peers.values(), this.#stroke.layer];
  }

  #targets(
    layer: PreviewLayer
  ): Iterable<Terrain> {
    return this.#stroke?.layer === layer ? this.#terrains() : [this.#displayed];
  }

  #mirror(
    terrain: Terrain
  ): void {
    const confirmed = this.#document.terrain;
    terrain.clear();
    const { overview } = confirmed;
    for (const coord of overview.coords()) {
      const chunk = confirmed.chunk(coord);
      const samples = overview.samples(coord);
      if (chunk !== undefined) {
        terrain.addChunk(coord, chunk.contents());
      }
      else if (samples !== undefined) {
        terrain.addUnloadedChunk(coord, samples, overview.materials(coord), overview.detail(coord));
      }
    }
  }

  #write<TName extends ChunkChannel>(
    layer: PreviewLayer<TName>,
    patches: Iterable<ChannelPatches[TName]>
  ): ChannelPatches[TName][] {
    const { channel } = layer;
    const accepted: ChannelPatches[TName][] = [];
    for (const patch of patches) {
      const copy = channel.decodeTile(patch.tile, channel.encodeTile(patch));
      if (copy === null) {
        throw new RangeError(`Tile ${patch.tile.key} holds invalid ${channel.name}.`);
      }
      if (fits(this.#displayed, channel, patch.tile)) {
        accepted.push(copy);
      }
    }
    if (accepted.length === 0) {
      return accepted;
    }

    for (const patch of accepted) {
      for (const terrain of this.#targets(layer)) {
        channel.write(terrain, patch);
      }
      layer.write({ patch, order: ++this.#writes });
    }
    this.emit("tilesChanged", channel.name, accepted.map(({ tile }) => tile));

    return accepted;
  }

  #replay(
    covers: (tile: TileCoord) => boolean
  ): void {
    const surviving = this.#layers().flatMap((layer) => Array.from(
      layer.tiles(),
      ({ patch, order }) => {
        return { layer, patch, order };
      }
    )).filter(({ patch }) => covers(patch.tile));
    surviving.sort((left, right) => left.order - right.order);
    for (const { layer, patch } of surviving) {
      for (const terrain of this.#targets(layer)) {
        layer.channel.write(terrain, patch);
      }
    }
  }

  #commit(
    stroke: ActiveStroke
  ): boolean {
    const { layer } = stroke;
    const patches = layer.take();
    if (patches.length === 0) {
      return false;
    }

    const tiles = patches.map(({ tile }) => tile);
    this.#confirmStroke(stroke, tiles);
    const committed = this.#document.patch(layer.channel.name, patches);
    if (!committed) {
      this.#refresh(layer.channel, tiles);
    }
    this.#strokeSettled(tiles);

    return committed;
  }

  #finish(
    stroke: ActiveStroke,
    commit: boolean
  ): boolean {
    let committed = false;
    if (commit) {
      committed = this.#commit(stroke);
    }
    else {
      const { layer } = stroke;
      const tiles = layer.take().map(({ tile }) => tile);
      this.#confirmStroke(stroke, tiles);
      this.#refresh(layer.channel, tiles);
      this.#strokeSettled(tiles);
    }
    this.#stroke = null;

    return committed;
  }

  #confirmStroke(
    { layer, terrain }: ActiveStroke,
    tiles: readonly TileCoord[]
  ): void {
    if (terrain !== this.#displayed) {
      this.#restore(terrain, layer.channel, tiles);
    }
  }

  #forget(
    covers: (tile: TileCoord, layer: PreviewLayer) => boolean
  ): TileCoord[] {
    for (const [peerId, layer] of this.#peers) {
      layer.forget((tile) => covers(tile, layer));
      if (layer.size === 0) {
        this.#peers.delete(peerId);
      }
    }
    const own = this.#stroke?.layer;

    return own?.forget((tile) => covers(tile, own)) ?? [];
  }

  #strokeSettled(
    tiles: readonly TileCoord[]
  ): void {
    if (tiles.length > 0) {
      this.emit("strokeSettled", tiles);
    }
  }

  #refresh(
    channel: TerrainChannel,
    tiles: readonly TileCoord[]
  ): void {
    const changed = this.#restore(
      this.#displayed,
      channel,
      tiles,
      (key) => this.#topPreview(channel, key)
    );
    if (changed.length > 0) {
      this.emit("tilesChanged", channel.name, changed);
    }
  }

  #restore(
    terrain: Terrain,
    channel: TerrainChannel,
    tiles: readonly TileCoord[],
    previewAt: (key: TileKey) => PreviewTile | undefined = () => undefined
  ): TileCoord[] {
    const changed: TileCoord[] = [];
    for (const tile of tiles) {
      const shown = terrain.chunk(tile.chunk);
      const confirmed = this.#document.terrain.chunk(tile.chunk);
      if (
        shown === undefined || !fits(terrain, channel, tile) ||
        confirmed === undefined || !fits(this.#document.terrain, channel, tile)
      ) {
        continue;
      }

      const patch = previewAt(tile.key)?.patch ?? channel.read(confirmed, tile);
      const before = channel.encodeTile(channel.read(shown, tile));
      const after = channel.encodeTile(patch);
      if (before.some((byte, index) => byte !== after[index])) {
        channel.write(terrain, patch);
        changed.push(tile);
      }
    }

    return changed;
  }

  #topPreview(
    channel: TerrainChannel,
    key: TileKey
  ): PreviewTile | undefined {
    let top: PreviewTile | undefined;
    for (const layer of this.#layers()) {
      const tile = layer.channel === channel ? layer.tile(key) : undefined;
      if (tile !== undefined && (top === undefined || tile.order > top.order)) {
        top = tile;
      }
    }

    return top;
  }
}

class LocalStroke<TName extends ChunkChannel> implements TerrainStroke<TName> {
  readonly terrain: TerrainReader;

  #controls: StrokeControls<TName>;

  constructor(
    terrain: TerrainReader,
    controls: StrokeControls<TName>
  ) {
    this.terrain = terrain;
    this.#controls = controls;
  }

  get ended(): boolean {
    return !this.#controls.active();
  }

  write(
    patches: Iterable<ChannelPatches[TName]>
  ): void {
    this.#controls.write(patches);
  }

  commit(): boolean {
    return this.#controls.commit();
  }

  end(): boolean {
    return this.#controls.finish(true);
  }

  cancel(): void {
    this.#controls.finish(false);
  }
}

function fits(
  terrain: TerrainReader,
  channel: TerrainChannel,
  tile: TileCoord
): boolean {
  const chunk = terrain.chunk(tile.chunk);

  return chunk !== undefined && channel.tileTier(chunk.tier) === tile.tier;
}
