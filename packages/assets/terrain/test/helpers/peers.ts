// Import Node.js Dependencies
import type { TestContext } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LiveAssetSession,
  type MockAssetRoom
} from "@jolly-pixel/asset-server/testing";
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  TILES_PER_CHUNK,
  TileCoord,
  terrainSnapshot,
  type TerrainManifest,
  type TerrainModel
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  TerrainInterest,
  terrainAssetKind,
  type TerrainNetworkCommand
} from "#src/index.ts";
import { MAX_PATCH_TILES } from "#src/model/TerrainCommand.schema.ts";
import {
  TerrainLiveReceiver,
  TerrainLiveSender,
  TerrainPreview,
  terrainDocumentKind,
  type TerrainDocument
} from "#src/network/client.ts";
import {
  heights,
  tileHeights
} from "./terrain.ts";

// CONSTANTS
export const EDGE_TILE = new TileCoord(new ChunkCoord(1, 0), 0, 2);
export const ORIGIN_TILE = new TileCoord(new ChunkCoord(0, 0), 3, 2);
const kDocumentKind = terrainDocumentKind();
const kChunkTiles = TILES_PER_CHUNK * TILES_PER_CHUNK;
const kWideBlockChunks = Math.floor(MAX_PATCH_TILES / kChunkTiles) + 1;
const kWideBlockColumns = 9;

export const WIDE_BLOCK_CENTRE = new ChunkCoord(4, 4);

export interface TerrainPeer {
  readonly room: MockAssetRoom<TerrainNetworkCommand, TerrainManifest>;
  readonly document: TerrainDocument;
  readonly preview: TerrainPreview;
  readonly sender: TerrainLiveSender;
  readonly receiver: TerrainLiveReceiver;
}

export interface JoinOptions {
  interestChunkX?: number;
  /**
   * @default 0
   */
  interestChunkZ?: number;
  /**
   * Chunk the peer's stream follows.
   * @default (0, 0)
   */
  streamCentre?: ChunkCoord;
}

export interface GridOptions {
  width: number;
  /**
   * @default 1
   */
  rows?: number;
  chunkHeights(x: number, z: number): Uint8Array;
}

function syncDocument(
  room: TerrainPeer["room"]
) {
  const synced = kDocumentKind.syncDocument(room);
  const { document } = synced;
  const preview = new TerrainPreview(document);
  const sender = new TerrainLiveSender({ room, preview });
  const receiver = new TerrainLiveReceiver({ room, preview });

  return {
    room,
    document,
    preview,
    sender,
    receiver,
    ready: synced.ready,
    dispose() {
      receiver.dispose();
      sender.dispose();
      preview.dispose();
      synced.dispose();
    }
  };
}

export function terrainPeers(
  converged?: (document: TerrainDocument, state: TerrainModel) => void
) {
  const session = new LiveAssetSession(terrainAssetKind(), { syncDocument }, { converged });

  return {
    server: session.server,
    send: session.send.bind(session),
    settle: () => session.settle(),
    dispose: () => session.dispose(),
    async join(
      clientId: string,
      options: JoinOptions = {}
    ): Promise<TerrainPeer> {
      const {
        interestChunkX,
        interestChunkZ = 0,
        streamCentre = new ChunkCoord(0, 0)
      } = options;
      const { synced } = await session.join(clientId);
      synced.document.stream.follow(streamCentre);
      if (interestChunkX !== undefined) {
        synced.sender.publishInterest(
          TerrainInterest.around(interestChunkX * CHUNK_SAMPLES, interestChunkZ * CHUNK_SAMPLES, 1)
        );
      }
      await session.settle();

      return synced;
    }
  };
}

export async function gridPeers(
  t: TestContext,
  options: GridOptions
) {
  const { width, rows = 1, chunkHeights } = options;
  const peers = terrainPeers();
  t.after(peers.dispose);
  for (let z = 0; z < rows; z++) {
    for (let x = z === 0 ? 1 : 0; x < width; x++) {
      await peers.send("X", { action: "chunk-added", x, z, heights: chunkHeights(x, z) });
    }
  }

  return peers;
}

export async function edgePeerSetup() {
  const peers = terrainPeers(
    (document, state) => assert.deepEqual(terrainSnapshot(document), terrainSnapshot(state))
  );
  await peers.send("A", { action: "chunk-added", x: 1, z: 0, heights: heights(8) });
  const peer = await peers.join("B");

  function sculpt(
    height: number,
    tiles: TileCoord[] = [EDGE_TILE]
  ): boolean {
    return peer.document.patch("heights", tiles.map((tile) => {
      return { tile, heights: tileHeights(height) };
    }));
  }

  return {
    ...peers,
    ...peer,
    sculpt
  };
}

export async function addWideChunkBlock(
  server: ReturnType<typeof terrainPeers>["server"]
): Promise<TileCoord[]> {
  const tiles: TileCoord[] = [];
  for (let index = 0; index < kWideBlockChunks; index++) {
    const chunk = new ChunkCoord(index % kWideBlockColumns, 1 + Math.floor(index / kWideBlockColumns));
    await server.send("X", { action: "chunk-added", x: chunk.x, z: chunk.z, heights: heights(0) });
    for (let index = 0; index < kChunkTiles; index++) {
      tiles.push(TileCoord.fromIndex(chunk, index));
    }
  }

  return tiles;
}
