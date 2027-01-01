// Import Third-party Dependencies
import {
  PresenceChannel,
  type PresenceChange,
  type Room
} from "@jolly-pixel/network/client";
import type { PresencePeer } from "@jolly-pixel/ui";
import {
  DriveSession,
  FollowedPeer,
  PeerFollow,
  PeopleFilter
} from "@jolly-pixel/ui/network";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { PlaybackMode } from "../player/PlaybackMode.ts";
import type { SoundPlayer } from "../player/SoundPlayer.ts";
import { PlaybackBeacon } from "./PlaybackBeacon.ts";
import { PlaybackMark } from "./PlaybackMark.ts";
import {
  Playheads,
  type PeerPlayhead,
  type PlacedPeer
} from "./Playheads.ts";

// CONSTANTS
const kPlaybackKey = "playback";

export type SoundCollaborationEvents = {
  change: () => void;
  peersChange: (peers: readonly PresencePeer[]) => void;
};

export interface SoundCollaborationOptions {
  room: Room;
  player: SoundPlayer;
  /**
   * @default PeerFollow.page
   */
  follow?: PeerFollow;
  /**
   * @default PeopleFilter.page
   */
  people?: PeopleFilter;
}

export class SoundCollaboration {
  readonly session: DriveSession;

  #player: SoundPlayer;
  #people: PeopleFilter;
  #events = new Emitter<SoundCollaborationEvents>();
  #playback: PresenceChannel<PlaybackMark | null>;
  #beacon: PlaybackBeacon;
  #followed: FollowedPeer;
  #followedId: string | null = null;
  #following = new AbortController();
  #unsubscribe: Array<() => void>;

  #onFollowed = (
    clientId: string | null
  ): void => {
    if (clientId === this.#followedId) {
      return;
    }

    this.#followedId = clientId;
    if (clientId === null) {
      this.#player.pause();
    }
    else {
      this.session.leave();
      this.#mirror(this.#sharedMark(clientId));
    }
    this.#events.emit("change");
  };

  #onPlayback = (
    change: PresenceChange<PlaybackMark | null>
  ): void => {
    if (change.clientId === this.#mirroredId && change.value !== undefined) {
      this.#mirror(change.value);
    }
    this.#events.emit("change");
  };

  constructor(
    options: SoundCollaborationOptions
  ) {
    const {
      room,
      player,
      follow = PeerFollow.page,
      people = PeopleFilter.page
    } = options;
    this.#player = player;
    this.#people = people;
    this.#playback = new PresenceChannel<PlaybackMark | null>(room, {
      key: kPlaybackKey,
      decode: (value) => PlaybackMark.parse(value)
    });
    this.session = new DriveSession({
      room,
      publish: (peers) => {
        this.#events.emit("peersChange", peers);
        this.#events.emit("change");
      },
      onJoinChange: (driverId) => {
        if (driverId === null) {
          this.#beacon.announce();
        }
        else if (this.#followedId === null) {
          this.#mirror(this.#sharedMark(driverId));
        }
        this.#events.emit("change");
      }
    });
    this.#beacon = new PlaybackBeacon({
      channel: this.#playback,
      player,
      listening: () => this.session.joinedId !== null
    });

    this.#playback.on("change", this.#onPlayback);
    this.#unsubscribe = [
      player.subscribe("sound", () => this.#rejoin()),
      player.subscribe("resumed", () => {
        if (this.#mirroredId === null) {
          this.#beacon.announce();
        }
        else {
          this.#rejoin();
        }
      }),
      follow.mirror()
    ];
    this.#followed = new FollowedPeer(room, {
      follow,
      publishing: kPlaybackKey
    });
    this.#followed.watch(this.#onFollowed, this.#following.signal);
    people.watch(
      () => this.#events.emit("change"),
      this.#following.signal
    );
  }

  get peers(): readonly PresencePeer[] {
    return this.session.peers;
  }

  subscribe<TEvent extends keyof SoundCollaborationEvents>(
    event: TEvent,
    listener: SoundCollaborationEvents[TEvent]
  ): () => void {
    return this.#events.subscribe(event, listener);
  }

  play(): void {
    this.session.leave();
    this.#player.play();
  }

  seek(
    position: number
  ): void {
    this.session.leave();
    this.#player.seek(position);
  }

  pause(): void {
    this.session.leave();
    this.#player.pause();
  }

  retune(
    mode: PlaybackMode
  ): void {
    this.session.leave();
    this.#player.retune(mode);
  }

  listenTo(
    clientId: string
  ): void {
    if (this.session.driverId === clientId) {
      this.session.join();

      return;
    }

    const mark = this.#sharedMark(clientId);
    if (mark !== null) {
      this.session.leave();
      this.#mirror(mark);
    }
  }

  playheads(): PeerPlayhead[] {
    const playheads = new Playheads(this.#placed(), this.session.driverId);

    return this.session.stance.kind === "alone" ?
      playheads.anonymous() :
      playheads.named();
  }

  dispose(): void {
    this.#following.abort();
    this.#followed.dispose();
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
    this.#beacon.dispose();
    this.#playback.off("change", this.#onPlayback);
    this.#playback.destroy();
    this.session.dispose();
    this.#events.removeAllListeners();
  }

  get #mirroredId(): string | null {
    return this.#followedId ?? this.session.joinedId;
  }

  #rejoin(): void {
    const mirroredId = this.#mirroredId;
    if (mirroredId !== null) {
      this.#mirror(this.#sharedMark(mirroredId));
    }
  }

  #mirror(
    mark: PlaybackMark | null
  ): void {
    if (mark === null) {
      this.#player.pause();
    }
    else {
      mark.mirrorInto(this.#player);
    }
  }

  #placed(): PlacedPeer[] {
    const { duration } = this.#player;
    if (duration === null) {
      return [];
    }

    return this.session.peers
      .filter((peer) => this.#people.shows(peer))
      .flatMap((peer) => this.#place(peer, duration) ?? []);
  }

  #place(
    peer: PresencePeer,
    duration: number
  ): PlacedPeer | null {
    if (peer.self === true) {
      const { elapsed } = this.#player;

      return elapsed === null ? null : {
        peer,
        position: elapsed / duration,
        listening: this.session.joinedId !== null
      };
    }

    const mark = this.#sharedMark(peer.clientId);
    const elapsed = mark?.elapsed(this.#player) ?? null;

    return mark === null || elapsed === null ? null : {
      peer,
      position: elapsed / duration,
      listening: mark.listening
    };
  }

  #sharedMark(
    clientId: string
  ): PlaybackMark | null {
    return this.#playback.values.get(clientId) ?? null;
  }
}
