// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { LiveAssetRoom } from "@jolly-pixel/asset-server/testing";
import {
  rankBetween,
  VoxelDocument,
  type VoxelWorldJSON
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { voxelMapAssetKind, type VoxelMapState } from "../../src/index.ts";
import { VoxelSyncClient } from "../../src/network/client.ts";
import type { VoxelMapNetworkCommand } from "../../src/network/voxelMap/types.ts";
import { createMockRoom } from "./room.ts";
import { makeAddedCommand } from "./networkCommands.ts";
import { flatPatch } from "./voxelPatch.ts";

// CONSTANTS
const kOrigin = {
  x: 0,
  y: 0,
  z: 0
};

export function layerNames(
  document: { world: { layers(): readonly { name: string; }[]; }; }
): string[] {
  return document.world.layers().map((layer) => layer.name);
}

export function readWorld(
  target: { save?: () => VoxelWorldJSON; toJSON?: () => VoxelWorldJSON; }
): unknown {
  const json = target.save?.() ?? target.toJSON?.();
  assert.ok(json);

  return json.layers;
}

export function moveToTop(
  state: VoxelMapState,
  layerId: string
): VoxelMapNetworkCommand {
  return {
    action: "layer-moved",
    layerId,
    metadata: { rank: rankBetween(state.world.layers()[0].rank, null) },
    ...header("A", 4)
  };
}

export function peerPatch(
  state: VoxelMapState,
  layerName: string,
  blockId: number,
  position = kOrigin
): VoxelMapNetworkCommand {
  const layer = state.world.findLayer(layerName);
  assert.ok(layer);

  return {
    action: "voxels-patched",
    layerId: layer.id,
    metadata: flatPatch([position.x, position.y, position.z, blockId, 0]),
    ...header("A", 4)
  };
}

export async function convergenceSetup() {
  const server = new LiveAssetRoom(voxelMapAssetKind({ chunkSize: 16 }));
  for (const [index, name] of ["L3", "L2", "L1"].entries()) {
    await server.receive("A", {
      ...makeAddedCommand(name),
      ...header("A", index + 1)
    });
  }

  const room = createMockRoom("B");
  const document = new VoxelDocument({ chunkSize: 16 });
  const { edits } = new VoxelSyncClient({
    room,
    document
  });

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
    deliver,
    async flush(): Promise<void> {
      for (const sent of room.sent.splice(0)) {
        await server.receive("B", sent);
      }
      for (; room.resyncs > 0; room.resyncs--) {
        await server.resync("B");
      }
    }
  };
}

export function header(
  clientId: string,
  seq: number
) {
  return {
    clientId,
    seq,
    timestamp: seq
  };
}
