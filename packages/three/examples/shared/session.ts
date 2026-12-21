// Import Third-party Dependencies
import * as network from "@jolly-pixel/network/client";
import { LocalStorageAdapter, type PresencePeer } from "@jolly-pixel/ui";
import { resolveStoredPrompt } from "@jolly-pixel/ui/elements/dialog";

// CONSTANTS
export const SESSION_STORAGE = new LocalStorageAdapter({
  resolve: () => sessionStorage
});

export interface SessionOptions {
  roomName: string;
  title: string;
  storageKey: string;
}

export type PeerAppearance = Pick<PresencePeer, "color" | "badge">;

export class Session {
  readonly peerId = crypto.randomUUID();
  readonly username: string;
  readonly room: network.Room;

  #storageKey: string;

  static async join(
    options: SessionOptions
  ): Promise<Session> {
    const username = await resolveStoredPrompt({
      title: options.title,
      label: "Username",
      confirmLabel: "Join",
      storage: SESSION_STORAGE,
      storageKey: options.storageKey,
      fallbackValue: "Guest"
    });

    return new Session(username, options);
  }

  private constructor(
    username: string,
    options: SessionOptions
  ) {
    this.username = username;
    this.#storageKey = options.storageKey;

    const client = new network.Client({
      profile: {
        username,
        peerId: this.peerId
      }
    });
    this.room = client.room(options.roomName);
    this.room.join();
  }

  onPeersChange(
    listener: () => void
  ): void {
    this.room.on("sync", listener);
    this.room.on("peer-joined", listener);
    this.room.on("peer-left", listener);
  }

  presence(
    self: PeerAppearance,
    describe: (clientId: string, profile: network.PeerProfile) => PeerAppearance
  ): PresencePeer[] {
    const remote = [...this.room.peers.values()].map((peer) => {
      const profile = network.parsePeerProfile(peer.profile);

      return {
        clientId: peer.clientId,
        displayName: profile.username,
        ...describe(peer.clientId, profile)
      };
    });

    return [
      {
        clientId: this.peerId,
        displayName: this.username,
        self: true,
        ...self
      },
      ...remote.sort((a, b) => a.clientId.localeCompare(b.clientId))
    ];
  }

  rename(): void {
    sessionStorage.removeItem(this.#storageKey);
    window.location.reload();
  }
}
