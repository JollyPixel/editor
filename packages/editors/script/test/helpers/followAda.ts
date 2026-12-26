// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/editor.host";
import type { PeerMetadata } from "@jolly-pixel/network/client";
import type { FakeRoom } from "@jolly-pixel/network/testing";

export function shareAsAda(
  room: FakeRoom,
  presence: PeerMetadata
): void {
  if (room.peers.has("client-7")) {
    room.patchPeerPresence("client-7", presence);
  }
  else {
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence
    });
  }
}

export function followAda(
  context: TestContext
): () => void {
  function unfollow(): void {
    PeerFollow.page.personId = null;
  }
  context.after(unfollow);
  PeerFollow.page.personId = "ada";

  return unfollow;
}
