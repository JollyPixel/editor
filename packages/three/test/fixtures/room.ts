// Import Third-party Dependencies
import type {
  PeerMetadata,
  RoomEventMap
} from "@jolly-pixel/network/client";
import * as network from "@jolly-pixel/network/testing";

// CONSTANTS
const kEvents: (keyof RoomEventMap)[] = [
  "denied",
  "error",
  "left",
  "malformed",
  "message",
  "peer-joined",
  "peer-left",
  "peer-presence",
  "peer-profile",
  "rights",
  "sync"
];

export class FakeRoom extends network.FakeRoom {
  constructor() {
    super({
      id: "three:test",
      clientId: "local-uuid-nobody-sees"
    });
  }

  subscribedEvents(): string[] {
    return kEvents.filter((type) => this.listenerCount(type) > 0);
  }

  emitPresence(
    clientId: string,
    patch: PeerMetadata
  ): void {
    this.emit("peer-presence", { clientId, patch });
  }
}
