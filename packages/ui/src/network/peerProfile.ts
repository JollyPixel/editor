// Import Third-party Dependencies
import type {
  PeerActivity,
  PeerMetadata,
  PeerProfileMetadata,
  Room
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import type { PeerIdentity } from "../peer/identity/PeerIdentity.ts";
import type { PeerMark } from "../peer/PeerMarks.ts";
import { compareClientIds } from "../peer/peerOrder.ts";
import type { PresencePeer } from "../peer/PresencePeer.ts";
import { personKey } from "./personKey.ts";
import {
  RoomMember,
  type RoomMemberInit
} from "./RoomMember.ts";

export interface PeerProfileOptions {
  /**
   * Joins as an observer, which collaborator lists leave out.
   * @default false
   */
  observer?: boolean;
}

export function toPeerProfileMetadata(
  identity: PeerIdentity,
  options: PeerProfileOptions = {}
): PeerProfileMetadata {
  const profile: PeerProfileMetadata = {
    username: identity.username,
    peerId: identity.peerId
  };

  return options.observer === true ?
    {
      ...profile,
      observer: true
    } :
    profile;
}

export function peerProfileColor(
  clientId: string,
  profile: PeerMetadata | undefined
): string {
  return new RoomMember({ clientId, profile }).color;
}

export function formatPeerActivity(
  activity: PeerActivity
): string {
  return RoomMember.formatActivity(activity);
}

export function toPresencePeer(
  member: RoomMemberInit
): PresencePeer {
  return new RoomMember(member).toPresencePeer();
}

export function remotePeers(
  room: Pick<Room, "peers">
): PresencePeer[] {
  const peers: PresencePeer[] = [];
  for (const peer of room.peers.values()) {
    const member = new RoomMember(peer);
    if (!member.observer) {
      peers.push(member.toPresencePeer());
    }
  }

  return peers.sort(
    (left, right) => compareClientIds(left.clientId, right.clientId)
  );
}

export function localPeer(
  room: Pick<Room, "clientId" | "profile">
): PresencePeer {
  return {
    ...toPresencePeer({
      clientId: room.clientId ?? "",
      profile: room.profile
    }),
    self: true
  };
}

export function roomPeers(
  room: Pick<Room, "clientId" | "profile" | "peers">
): PresencePeer[] {
  return [localPeer(room), ...remotePeers(room)];
}

export function groupPeers(
  peers: Iterable<PresencePeer>
): Map<string, PresencePeer> {
  const people = new Map<string, PresencePeer>();
  for (const peer of peers) {
    const key = personKey(peer);
    const person = people.get(key);
    if (person === undefined) {
      people.set(key, peer);
    }
    else if (person.activity === undefined && peer.activity !== undefined) {
      people.set(key, {
        ...person,
        activity: peer.activity
      });
    }
  }

  return people;
}

export function markedPeers<TValue>(
  room: Pick<Room, "peers">,
  values: ReadonlyMap<string, TValue | null>
): PeerMark<TValue>[] {
  const marks: PeerMark<TValue>[] = [];
  for (const peer of remotePeers(room)) {
    const value = values.get(peer.clientId);
    if (value !== undefined && value !== null) {
      marks.push([peer, value]);
    }
  }

  return marks;
}
