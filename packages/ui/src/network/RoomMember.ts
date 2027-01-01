// Import Third-party Dependencies
import {
  GUEST_VIA,
  parsePeerActivity,
  parsePeerProfile,
  type PeerActivity,
  type PeerMetadata,
  type PeerProfile
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { peerColor } from "../peer/peerColor.ts";
import type { PresencePeer } from "../peer/PresencePeer.ts";
import { personKey } from "./personKey.ts";

export interface RoomMemberInit {
  clientId: string;
  profile?: PeerMetadata;
  presence?: PeerMetadata;
}

export class RoomMember {
  static formatActivity(
    activity: PeerActivity
  ): string {
    return activity.progress === undefined ?
      activity.label :
      `${activity.label} · ${Math.round(activity.progress * 100)}%`;
  }

  readonly clientId: string;
  readonly #metadata: PeerMetadata | undefined;
  readonly #presence: PeerMetadata | undefined;
  #parsedProfile: PeerProfile | null = null;

  constructor(
    init: RoomMemberInit
  ) {
    this.clientId = init.clientId;
    this.#metadata = init.profile;
    this.#presence = init.presence;
  }

  get personKey(): string {
    return personKey({
      clientId: this.clientId,
      peerId: this.#profile.peerId
    });
  }

  get displayName(): string {
    return this.#profile.username;
  }

  get color(): string {
    return peerColor(this.personKey);
  }

  get observer(): boolean {
    return this.#profile.observer === true;
  }

  get activity(): string | undefined {
    const activity = parsePeerActivity(this.#presence);

    return activity === null ? undefined : RoomMember.formatActivity(activity);
  }

  get #profile(): PeerProfile {
    this.#parsedProfile ??= parsePeerProfile(this.#metadata);

    return this.#parsedProfile;
  }

  toPresencePeer(): PresencePeer {
    const { peerId, avatar, via, visitor } = this.#profile;
    const { activity } = this;

    return {
      clientId: this.clientId,
      displayName: this.displayName,
      color: this.color,
      peerId,
      avatar,
      ...(via === undefined ? {} : {
        badge: via === GUEST_VIA ? GUEST_VIA : `via ${via}`
      }),
      ...(visitor === true ? { visitor } : {}),
      ...(activity === undefined ? {} : { activity })
    };
  }
}
