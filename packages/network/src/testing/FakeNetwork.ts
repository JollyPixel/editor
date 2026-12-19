// Import Internal Dependencies
import type { PeerMetadata } from "../protocol/types.ts";
import { FakeRoom } from "./FakeRoom.ts";

class ConnectedRoom extends FakeRoom {
  readonly #network: FakeNetwork;

  constructor(
    network: FakeNetwork,
    clientId: string
  ) {
    super({
      clientId,
      role: "editor",
      profile: {
        username: clientId,
        peerId: clientId
      }
    });
    this.#network = network;
  }

  override updatePresence(
    patch: PeerMetadata
  ): void {
    super.updatePresence(patch);
    this.#network.deliver(this, this.presencePatches.at(-1) ?? {});
  }

  override leave(): void {
    super.leave();
    this.#network.disconnect(this);
  }
}

export class FakeNetwork {
  #rooms: FakeRoom[] = [];

  connect(
    clientId: string
  ): FakeRoom {
    const room = new ConnectedRoom(this, clientId);
    for (const other of this.#rooms) {
      other.peers.set(clientId, room.asPeer());
      other.emit("peer-joined", { clientId });
      room.peers.set(other.asPeer().clientId, other.asPeer());
    }
    this.#rooms.push(room);

    return room;
  }

  disconnect(
    room: FakeRoom
  ): void {
    const { clientId } = room.asPeer();
    this.#rooms = this.#rooms.filter((other) => other !== room);
    for (const other of this.#rooms) {
      other.peers.delete(clientId);
      other.emit("peer-left", { clientId });
    }
  }

  deliver(
    sender: FakeRoom,
    patch: PeerMetadata
  ): void {
    const peer = sender.asPeer();
    for (const other of this.#rooms) {
      if (other !== sender && other.peers.has(peer.clientId)) {
        other.peers.set(peer.clientId, peer);
        other.emit("peer-presence", {
          clientId: peer.clientId,
          patch
        });
      }
    }
  }
}
