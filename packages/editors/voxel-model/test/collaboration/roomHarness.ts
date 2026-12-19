// Import Third-party Dependencies
import type * as network from "@jolly-pixel/network";
import {
  FakeRoom,
  type FakePeerOptions
} from "@jolly-pixel/network/testing";
import type {
  VoxelModelRoom,
  VoxelModelServerMessage
} from "@jolly-pixel/asset.voxel-model/client";

type RoomEvents = network.RoomEventMap<VoxelModelServerMessage>;

export type RoomEvent =
  | "peer-joined"
  | "peer-left"
  | "peer-presence";

export interface RoomHarness {
  room: VoxelModelRoom;
  published: network.PeerMetadata[];
  addPeer(
    clientId: string,
    options?: FakePeerOptions
  ): void;
  removePeer(
    clientId: string
  ): void;
  emitSync(): void;
  emit<K extends RoomEvent>(
    event: K,
    ...args: Parameters<RoomEvents[K]>
  ): void;
  listenerCount(
    event: keyof RoomEvents
  ): number;
}

export function createRoomHarness(): RoomHarness {
  const room = new FakeRoom<
    Parameters<VoxelModelRoom["send"]>[0],
    VoxelModelServerMessage
  >({ id: "model-room" });

  return {
    room,
    published: room.presencePatches,
    addPeer(clientId, options) {
      room.seedPeer(clientId, options);
    },
    removePeer(clientId) {
      room.peers.delete(clientId);
    },
    emitSync() {
      room.admit();
    },
    emit(event, ...args) {
      room.emit(event, ...args);
    },
    listenerCount(event) {
      return room.listenerCount(event);
    }
  };
}
