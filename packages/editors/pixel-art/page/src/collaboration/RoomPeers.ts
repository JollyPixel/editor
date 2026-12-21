// Import Third-party Dependencies
import type { Room } from "@jolly-pixel/network/client";
import type {
  PeerListSource,
  PresencePeer
} from "@jolly-pixel/ui";
import { PeerRoster } from "@jolly-pixel/ui/network";
import { Emitter } from "@openally/emitt";

export type RoomPeersEvents = {
  peersChange: (
    peers: readonly PresencePeer[]
  ) => void;
};

export class RoomPeers extends Emitter<RoomPeersEvents> implements PeerListSource {
  #peers: readonly PresencePeer[] = [];
  #roster: PeerRoster;

  constructor(
    room: Room
  ) {
    super();
    this.#roster = new PeerRoster({
      room,
      publish: (peers) => {
        this.#peers = peers;
        this.emit("peersChange", peers);
      }
    });
  }

  get peers(): readonly PresencePeer[] {
    return this.#peers;
  }

  dispose(): void {
    this.#roster.dispose();
  }
}
