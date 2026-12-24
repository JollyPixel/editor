// Import Third-party Dependencies
import type {
  PeerMetadata,
  Right
} from "@jolly-pixel/network/client";
import { FakeRoom } from "@jolly-pixel/network/testing";
import {
  AGENT_CHAT_SAY,
  OPEN_ASSETS_KEY,
  type OpenAssets
} from "@jolly-pixel/server";
import type { AgentChatRoom } from "@jolly-pixel/server/client";

// CONSTANTS
export const ADA: PeerMetadata = {
  username: "Ada",
  peerId: "ada"
};

export class ChatRoom extends FakeRoom<
  Parameters<AgentChatRoom["send"]>[0],
  Parameters<Parameters<AgentChatRoom["on"]>[1]>[0]
> {
  constructor(
    profile: PeerMetadata = ADA,
    sayRight: Right = "write"
  ) {
    super({
      id: "agent-chat",
      role: "member",
      profile,
      rights: { [AGENT_CHAT_SAY]: sayRight },
      right: "void"
    });
  }

  shows(
    clientId: string,
    focused: string | null,
    details: Partial<OpenAssets> = {}
  ): void {
    const presence = {
      [OPEN_ASSETS_KEY]: {
        open: focused === null ? [] : [focused],
        focused,
        ...details
      }
    };
    if (this.peers.has(clientId)) {
      this.patchPeerPresence(clientId, presence);

      return;
    }

    const [peerId] = clientId.split("-");
    this.addPeer(clientId, {
      profile: {
        username: peerId.charAt(0).toUpperCase() + peerId.slice(1),
        peerId
      },
      presence
    });
  }
}
