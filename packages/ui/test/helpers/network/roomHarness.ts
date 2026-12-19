// Import Third-party Dependencies
import type {
  PeerMetadata,
  Room,
  RoomEventMap
} from "@jolly-pixel/network/client";
import {
  FakeRoom,
  type FakePeerOptions
} from "@jolly-pixel/network/testing";

export type RoomEvent =
  | "sync"
  | "peer-joined"
  | "peer-left"
  | "peer-presence"
  | "peer-profile";

export interface RoomHarness {
  room: Room;
  published: PeerMetadata[];
  addPeer(
    clientId: string,
    options?: FakePeerOptions
  ): void;
  removePeer(
    clientId: string
  ): void;
  admitProfile(
    profile: PeerMetadata
  ): void;
  sync(): void;
  emit<K extends RoomEvent>(
    event: K,
    ...args: Parameters<RoomEventMap[K]>
  ): void;
  listenerCount(
    event: RoomEvent
  ): number;
}

export function createRoomHarness(
  claimedProfile: PeerMetadata = {}
): RoomHarness {
  const room = new FakeRoom({
    id: "room",
    profile: claimedProfile
  });

  return {
    room,
    published: room.presencePatches,
    addPeer(clientId, options) {
      room.seedPeer(clientId, options);
    },
    removePeer(clientId) {
      room.peers.delete(clientId);
    },
    admitProfile(profile) {
      room.profile = profile;
    },
    sync() {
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
