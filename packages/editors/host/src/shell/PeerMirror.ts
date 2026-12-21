// Import Third-party Dependencies
import {
  PresenceChannel,
  type PresenceChange,
  type PresenceDecoder,
  type Room
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { FollowedPeer } from "./FollowedPeer.ts";
import type { PeerFollow } from "./PeerFollow.ts";

// CONSTANTS
const kPresenceKey = "mirror";

export interface PeerMirrorLocal<TState> {
  read(): TState;
  subscribe(
    listener: () => void
  ): () => void;
}

export interface PeerMirrorOptions<TState> {
  room: Room;
  decode: PresenceDecoder<TState>;
  local: PeerMirrorLocal<TState>;
  adopt: (state: TState) => void;
  release: (own: TState) => void;
  arrivals?: (listener: () => void) => () => void;
  follow?: PeerFollow;
  /**
   * @default "mirror"
   */
  key?: string;
}

export class PeerMirror<TState> {
  #channel: PresenceChannel<TState>;
  #local: PeerMirrorLocal<TState>;
  #adopt: (state: TState) => void;
  #release: (own: TState) => void;
  #followed: FollowedPeer;
  #clientId: string | null = null;
  #own: { state: TState; } | null = null;
  #unsubscribeLocal: () => void;
  #unsubscribeArrivals: () => void;
  #mirroring = new AbortController();

  constructor(
    options: PeerMirrorOptions<TState>
  ) {
    this.#local = options.local;
    this.#adopt = options.adopt;
    this.#release = options.release;
    const key = options.key ?? kPresenceKey;
    this.#channel = new PresenceChannel(options.room, {
      key,
      decode: options.decode,
      equals: (left, right) => JSON.stringify(left) === JSON.stringify(right)
    });
    this.#channel.on("change", this.#onPeerChange);
    this.#unsubscribeLocal = this.#local.subscribe(this.#publishLocal);
    this.#publishLocal();
    this.#unsubscribeArrivals = options.arrivals?.(this.#adoptFollowed) ?? (() => undefined);
    this.#followed = new FollowedPeer(options.room, {
      follow: options.follow,
      publishing: key
    });
    this.#followed.watch(this.#onFollowed, this.#mirroring.signal);
  }

  shared(
    clientId: string
  ): TState | undefined {
    return this.#channel.values.get(clientId);
  }

  dispose(): void {
    this.#mirroring.abort();
    this.#followed.dispose();
    this.#unsubscribeLocal();
    this.#unsubscribeArrivals();
    this.#channel.off("change", this.#onPeerChange);
    this.#channel.destroy();
  }

  readonly #publishLocal = (): void => {
    this.#channel.publish(this.#local.read());
  };

  readonly #onFollowed = (
    clientId: string | null
  ): void => {
    this.#clientId = clientId;
    if (clientId === null) {
      const own = this.#own;
      this.#own = null;
      if (own !== null) {
        this.#release(own.state);
      }

      return;
    }

    this.#own ??= { state: this.#local.read() };
    this.#adoptFollowed();
  };

  readonly #adoptFollowed = (): void => {
    const state = this.#clientId === null ?
      undefined :
      this.#channel.values.get(this.#clientId);
    if (state !== undefined) {
      this.#adopt(state);
    }
  };

  readonly #onPeerChange = (
    change: PresenceChange<TState>
  ): void => {
    if (change.clientId === this.#clientId && change.value !== undefined) {
      this.#adopt(change.value);
    }
  };
}
