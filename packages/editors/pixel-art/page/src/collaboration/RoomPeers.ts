// Import Third-party Dependencies
import type { Room } from "@jolly-pixel/network/client";
import type {
  PeerListSource,
  PresencePeer
} from "@jolly-pixel/ui";
import { PeerRoster } from "@jolly-pixel/ui/network";

export type RoomPeersListener = (peers: readonly PresencePeer[]) => void;

export class RoomPeers implements PeerListSource {
  #peers: readonly PresencePeer[] = [];
  #listeners = new Set<RoomPeersListener>();
  #roster: PeerRoster;

  constructor(
    room: Room
  ) {
    this.#roster = new PeerRoster({
      room,
      publish: (peers) => {
        this.#peers = peers;
        for (const listener of [...this.#listeners]) {
          listener(peers);
        }
      }
    });
  }

  get peers(): readonly PresencePeer[] {
    return this.#peers;
  }

  subscribe(
    _event: "peersChange",
    listener: RoomPeersListener
  ): () => void {
    this.#listeners.add(listener);

    return () => {
      this.#listeners.delete(listener);
    };
  }

  dispose(): void {
    this.#listeners.clear();
    this.#roster.dispose();
  }
}
