// Import Third-party Dependencies
import { LiveAssetRoom, mockAssetRoom } from "@jolly-pixel/asset-server/testing";
import {
  rankBetween,
  VoxelDocument,
  type VoxelWorld,
  type VoxelWorldCommand,
  type VoxelWorldJSON
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { voxelMapAssetKind } from "#src/index.ts";
import { VoxelSyncClient } from "#src/network/client.ts";
import type { VoxelMapNetworkCommand } from "#src/network/voxelMap/types.ts";
import { mapCommand, ORIGIN } from "./commands.ts";
import { flatPatch } from "./voxelPatch.ts";

export function layerNames(
  { world }: { world: VoxelWorld; }
): string[] {
  return world.layers().map(({ name }) => name);
}

export async function convergenceSetup() {
  const server = new LiveAssetRoom(voxelMapAssetKind({ chunkSize: 16 }));
  const { world } = server.state;
  let peerSeq = 0;

  async function peer(
    command: VoxelWorldCommand
  ): Promise<void> {
    peerSeq++;
    await server.receive("A", mapCommand(command, {
      clientId: "A",
      seq: peerSeq,
      timestamp: peerSeq
    }));
  }

  for (const name of ["L3", "L2", "L1"]) {
    await peer({
      action: "added",
      layerId: name,
      metadata: {
        name,
        rank: rankBetween(world.layers()[0]?.rank ?? null, null),
        options: {}
      }
    });
  }

  const room = mockAssetRoom<VoxelMapNetworkCommand, VoxelWorldJSON>("B");
  const document = new VoxelDocument({ chunkSize: 16 });
  const { edits } = new VoxelSyncClient({ room, document });

  function deliver(): void {
    for (const message of server.take<VoxelWorldJSON>("B")) {
      room.receive(message);
    }
  }

  await server.connect("B");
  deliver();

  return {
    server,
    room,
    document,
    edits,
    peer,
    peerPatch: (layerId: string, blockId: number, { x, y, z } = ORIGIN) => peer({
      action: "voxels-patched",
      layerId,
      metadata: flatPatch([x, y, z, blockId, 0])
    }),
    peerMovesToTop: (layerId: string) => peer({
      action: "layer-moved",
      layerId,
      metadata: { rank: rankBetween(world.layers()[0].rank, null) }
    }),
    deliver,
    async exchange(): Promise<void> {
      for (const sent of room.sent.splice(0)) {
        await server.receive("B", sent);
      }
      for (; room.resyncs > 0; room.resyncs--) {
        await server.resync("B");
      }
      deliver();
    }
  };
}
