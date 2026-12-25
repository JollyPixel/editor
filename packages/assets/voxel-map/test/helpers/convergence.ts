// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LiveAssetSession,
  type MockAssetRoom
} from "@jolly-pixel/asset-server/testing";
import {
  rankBetween,
  VoxelDocument,
  type VoxelWorld
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { voxelMapAssetKind } from "#src/index.ts";
import { VoxelSyncClient } from "#src/network/client.ts";
import type { VoxelMapNetworkCommand } from "#src/network/voxelMap/types.ts";
import { ORIGIN } from "./commands.ts";
import { flatPatch } from "./voxelPatch.ts";

export function layerNames(
  { world }: { world: VoxelWorld; }
): string[] {
  return world.layers().map(({ name }) => name);
}

function syncDocument(
  room: MockAssetRoom<VoxelMapNetworkCommand, unknown>
) {
  const document = new VoxelDocument({ chunkSize: 16 });
  const client = new VoxelSyncClient({ room, document });

  return {
    document,
    edits: client.edits,
    ready: client.whenReady(),
    dispose: () => client.destroy()
  };
}

export async function convergenceSetup() {
  const session = new LiveAssetSession(voxelMapAssetKind({ chunkSize: 16 }), { syncDocument }, {
    converged(document, state) {
      assert.equal(document.chunkSize, state.world.chunkSize);
      assert.deepEqual(document.save().layers, state.toJSON().layers);
    }
  });
  const { world } = session.state;
  for (const name of ["L3", "L2", "L1"]) {
    await session.send("A", {
      action: "added",
      layerId: name,
      metadata: {
        name,
        rank: rankBetween(world.layers()[0]?.rank ?? null, null),
        options: {}
      }
    });
  }
  const author = await session.join("B");

  return {
    server: session.server,
    room: author.room,
    document: author.document,
    edits: author.synced.edits,
    peer: (command: object) => session.send("A", command),
    peerPatch: (layerId: string, blockId: number, { x, y, z } = ORIGIN) => session.send("A", {
      action: "voxels-patched",
      layerId,
      metadata: flatPatch([x, y, z, blockId, 0])
    }),
    peerMovesToTop: (layerId: string) => session.send("A", {
      action: "layer-moved",
      layerId,
      metadata: { rank: rankBetween(world.layers()[0].rank, null) }
    }),
    deliver: () => session.deliver(author),
    settle: () => session.settle()
  };
}
