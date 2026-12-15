// Import Third-party Dependencies
import {
  ASSET_ROOM_PARTS,
  ASSET_ROOM_SUBSCRIBE_PARTS,
  ASSET_ROOM_UNSUBSCRIBE_PARTS,
  partRequests,
  type AssetPartsRequest,
  type AssetRoomPartsMessage
} from "@jolly-pixel/asset-server/client";
import {
  ChunkCoord,
  type ChunkContents,
  type ChunkSource,
  type TerrainManifest,
  type TerrainStream
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { ChunkPart } from "../../model/ChunkPart.ts";
import type {
  TerrainRoom,
  TerrainServerMessage
} from "../types.ts";

interface AwaitedSnapshot {
  readonly manifest: TerrainManifest;
  readonly waiting: Set<string>;
  readonly heights: Map<string, Uint8Array>;
  readonly completed: PromiseWithResolvers<TerrainManifest>;
}

interface ChunkRead {
  readonly coords: readonly ChunkCoord[];
  readonly waiting: Set<string>;
  readonly parts: Map<string, Uint8Array>;
  readonly settled: PromiseWithResolvers<ChunkContents[]>;
}

export class ChunkPartsChannel implements ChunkSource {
  #room: TerrainRoom;
  #stream: TerrainStream;
  #clientId: string | null;
  #awaited: AwaitedSnapshot | null = null;
  #completions = new WeakMap<TerrainManifest, Promise<TerrainManifest>>();
  #consumed = new WeakMap<AssetRoomPartsMessage, ReadonlySet<string>>();
  #reads = new Set<ChunkRead>();

  #onMessage = (
    message: TerrainServerMessage
  ): void => {
    if (message.type === "snapshot") {
      this.#awaitHeights(message.data);
    }
    else if (message.type === ASSET_ROOM_PARTS) {
      this.#settleReads(message);
      this.#settleSnapshot(message);
    }
  };

  #onSync = (): void => {
    const previous = this.#clientId;
    this.#clientId = this.#room.clientId;
    if (previous === null || previous === this.#clientId) {
      return;
    }

    this.subscribe([...this.#stream.subscribed()]);
    for (const { coords } of this.#reads) {
      this.subscribe(coords);
    }
  };

  constructor(
    room: TerrainRoom,
    stream: TerrainStream
  ) {
    this.#room = room;
    this.#stream = stream;
    this.#clientId = room.clientId;
    room.on("message", this.#onMessage);
    room.on("sync", this.#onSync);
    stream.connect(this);
  }

  subscribe(
    coords: readonly ChunkCoord[]
  ): void {
    this.#request(ASSET_ROOM_SUBSCRIBE_PARTS, coords);
  }

  unsubscribe(
    coords: readonly ChunkCoord[]
  ): void {
    this.#request(ASSET_ROOM_UNSUBSCRIBE_PARTS, coords);
  }

  read(
    coords: readonly ChunkCoord[]
  ): Promise<ChunkContents[]> {
    const read: ChunkRead = {
      coords,
      waiting: new Set(coords.flatMap(ChunkPart.all).map(({ id }) => id)),
      parts: new Map(),
      settled: Promise.withResolvers()
    };
    this.#reads.add(read);
    this.subscribe(coords);

    return read.settled.promise;
  }

  complete(
    manifest: TerrainManifest
  ): TerrainManifest | Promise<TerrainManifest> {
    return this.#completions.get(manifest) ?? manifest;
  }

  load(
    message: AssetRoomPartsMessage
  ): void {
    const consumed = this.#consumed.get(message);
    for (const [partId, content] of Object.entries(message.parts)) {
      if (!(content instanceof Uint8Array) || consumed?.has(partId) === true) {
        continue;
      }

      const part = ChunkPart.parse(partId);
      const decoded = part?.decode(content) ?? null;
      if (part !== null && decoded !== null) {
        this.#stream.received(part.coord, decoded);
      }
    }
  }

  dispose(): void {
    this.#room.off("message", this.#onMessage);
    this.#room.off("sync", this.#onSync);
    this.#awaited = null;
    for (const { settled } of this.#reads) {
      settled.reject(new Error("The terrain room closed before its chunks arrived."));
    }
    this.#reads.clear();
  }

  #awaitHeights(
    manifest: TerrainManifest
  ): void {
    const superseded = this.#awaited;
    this.#awaited = null;
    const waiting = new Set(
      manifest.chunks
        .filter(({ x, z, heights }) => heights === undefined &&
          this.#stream.isSubscribed(new ChunkCoord(x, z)))
        .map(({ x, z }) => new ChunkPart(new ChunkCoord(x, z), "heights").id)
    );
    if (waiting.size > 0) {
      const completed = Promise.withResolvers<TerrainManifest>();
      this.#awaited = {
        manifest,
        waiting,
        heights: new Map(),
        completed
      };
      this.#completions.set(manifest, completed.promise);
    }
    superseded?.completed.resolve(this.complete(manifest));
  }

  #settleSnapshot(
    message: AssetRoomPartsMessage
  ): void {
    const awaited = this.#awaited;
    if (awaited === null) {
      return;
    }

    const consumed = new Set<string>();
    for (const [partId, content] of Object.entries(message.parts)) {
      if (awaited.waiting.delete(partId)) {
        consumed.add(partId);
        if (content instanceof Uint8Array) {
          awaited.heights.set(partId, content);
        }
      }
    }
    this.#consumed.set(message, consumed);
    if (awaited.waiting.size > 0) {
      return;
    }

    this.#awaited = null;
    const { manifest, heights, completed } = awaited;
    completed.resolve({
      ...manifest,
      chunks: manifest.chunks.map((chunk) => {
        const received = heights.get(new ChunkPart(new ChunkCoord(chunk.x, chunk.z), "heights").id);

        return received === undefined ? chunk : { ...chunk, heights: received };
      })
    });
  }

  #settleReads(
    message: AssetRoomPartsMessage
  ): void {
    for (const read of [...this.#reads]) {
      for (const [partId, content] of Object.entries(message.parts)) {
        if (read.waiting.delete(partId) && content instanceof Uint8Array) {
          read.parts.set(partId, content);
        }
      }
      if (read.waiting.size > 0) {
        continue;
      }

      this.#reads.delete(read);
      this.unsubscribe(read.coords.filter((coord) => !this.#stream.isSubscribed(coord)));
      read.settled.resolve(read.coords.flatMap(
        (coord) => ChunkPart.assemble(coord, read.parts) ?? []
      ));
    }
  }

  #request(
    action: AssetPartsRequest["action"],
    coords: readonly ChunkCoord[]
  ): void {
    for (const request of partRequests(action, coords.flatMap(ChunkPart.all).map(({ id }) => id))) {
      this.#room.send(request);
    }
  }
}
