// Import Third-party Dependencies
import type {
  PeerMetadata,
  Right
} from "@jolly-pixel/network/client";
import { FakeRoom } from "@jolly-pixel/network/testing";
import {
  AGENT_CHAT_HISTORY,
  AGENT_CHAT_SAID,
  AGENT_CHAT_SAY,
  type AgentChatEntry
} from "@jolly-pixel/server";
import type { AgentChatRoom } from "@jolly-pixel/server/client";

export interface ChatRoomHarness {
  room: AgentChatRoom;
  addPeer(
    clientId: string,
    profile: PeerMetadata,
    presence?: PeerMetadata
  ): void;
  readonly published: PeerMetadata[];
  readonly sent: unknown[];
  patchPresence(
    clientId: string,
    patch: PeerMetadata
  ): void;
  patchProfile(
    clientId: string,
    patch: PeerMetadata
  ): void;
  removePeer(
    clientId: string
  ): void;
  history(
    entries?: AgentChatEntry[]
  ): void;
  said(
    entry: AgentChatEntry
  ): void;
}

export function chatRoomHarness(
  sayRight: Right = "write",
  profile: PeerMetadata = {}
): ChatRoomHarness {
  const room = new FakeRoom<
    Parameters<AgentChatRoom["send"]>[0],
    Parameters<Parameters<AgentChatRoom["on"]>[1]>[0]
  >({
    id: "agent-chat",
    role: "member",
    profile,
    rights: { [AGENT_CHAT_SAY]: sayRight },
    right: "void"
  });

  return {
    room,
    published: room.presencePatches,
    sent: room.sent,
    addPeer(
      clientId,
      profile,
      presence = {}
    ) {
      room.addPeer(clientId, {
        role: "member",
        profile,
        presence
      });
    },
    patchPresence(clientId, patch) {
      room.patchPeerPresence(clientId, patch);
    },
    patchProfile(clientId, patch) {
      room.patchPeerProfile(clientId, patch);
    },
    removePeer(clientId) {
      room.removePeer(clientId);
    },
    history(entries = []) {
      room.receive({
        type: AGENT_CHAT_HISTORY,
        messages: entries
      });
    },
    said(entry) {
      room.receive({
        type: AGENT_CHAT_SAID,
        ...entry
      });
    }
  };
}
