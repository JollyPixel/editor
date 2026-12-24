// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PEER_ACTIVITY_KEY } from "@jolly-pixel/network";
import {
  AGENT_BRIDGE_PRESENCE_KEY,
  AGENT_CHAT_CANCEL,
  AGENT_CHAT_HISTORY,
  AGENT_CHAT_SAID,
  type AgentBridgeState,
  type AgentChatEntry
} from "@jolly-pixel/server";
import { AgentChatClient } from "@jolly-pixel/server/client";
import { NotificationQueue } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { StudioAgentChat } from "../../src/golem/StudioAgentChat.ts";
import { ChatRoom } from "../helpers/chatRoom.ts";
import { readChips } from "../helpers/notifications.ts";

// CONSTANTS
const kBuilder = {
  username: "Builder",
  peerId: "token-1",
  via: "golem",
  ownerId: "ada"
};
const kBobHelper = {
  ...kBuilder,
  username: "Helper",
  peerId: "token-2",
  ownerId: "bob"
};
const kAda = {
  username: "Ada",
  peerId: "ada"
};
const kRunningBridge: AgentBridgeState = {
  turn: "running",
  tool: "Run pnpm install",
  permissions: []
};

function chatIn(
  room: ChatRoom,
  notifications = new NotificationQueue(),
  disconnected: string[] = []
): StudioAgentChat {
  return new StudioAgentChat(new AgentChatClient(room), notifications, {
    disconnect: async(tokenId) => {
      disconnected.push(tokenId);
    }
  });
}

function entry(
  id: string,
  author: Pick<AgentChatEntry, "username" | "via" | "peerId">,
  text = "",
  at = 0
): AgentChatEntry {
  return {
    id,
    clientId: `${author.username}-client`,
    ...author,
    text,
    at
  };
}

describe("StudioAgentChat", () => {
  test("lists one agent per token with its owner and activity, and no person", async() => {
    const room = new ChatRoom();
    const disconnected: string[] = [];
    using chat = chatIn(room, undefined, disconnected);

    room.addPeer("alice", { profile: { username: "Alice" } });
    room.addPeer("builder", { profile: kBuilder });
    room.addPeer("builder-again", {
      profile: kBuilder,
      presence: {
        [PEER_ACTIVITY_KEY]: {
          label: "Placing trees",
          progress: 0.5,
          assetId: "scene-1"
        }
      }
    });
    room.addPeer("helper", { profile: kBobHelper });

    assert.deepEqual(
      chat.agents.map(({ username, tokenId, ownerId, activity }) => [
        username,
        tokenId,
        ownerId,
        activity
      ]),
      [
        ["Builder", "token-1", "ada", { label: "Placing trees · 50%", assetId: "scene-1" }],
        ["Helper", "token-2", "bob", null]
      ]
    );
    await chat.disconnect(chat.agents[1]);
    assert.deepEqual(disconnected, ["token-2"]);
  });

  test("draws each connected author with their current avatar", () => {
    const room = new ChatRoom({ ...kAda, avatar: "/ada?v=2" });
    using chat = chatIn(room);
    room.addPeer("builder", { profile: { ...kBuilder, avatar: "/builder?v=1" } });
    room.receive({
      type: AGENT_CHAT_HISTORY,
      messages: [
        entry("1", kAda),
        entry("2", kBuilder),
        entry("3", { username: "Bob", peerId: "bob" })
      ]
    });

    assert.deepEqual(
      chat.groups.map(({ avatar }) => avatar),
      ["/ada?v=2", "/builder?v=1", null]
    );

    let changes = 0;
    chat.addEventListener("change", () => changes++);
    room.patchPeerProfile("local", { avatar: "/ada?v=3" });
    room.patchPeerProfile("builder", { avatar: "/builder?v=2" });

    assert.equal(changes, 2);
    assert.deepEqual(
      chat.groups.map(({ avatar }) => avatar),
      ["/ada?v=3", "/builder?v=2", null]
    );
    assert.deepEqual(chat.agents.map(({ avatar }) => avatar), ["/builder?v=2"]);
  });

  test("notifies an agent's message only while the pane is hidden", () => {
    const room = new ChatRoom();
    const notifications = new NotificationQueue();
    using chat = chatIn(room, notifications);
    function said(
      message: AgentChatEntry
    ): void {
      room.receive({
        type: AGENT_CHAT_SAID,
        ...message
      });
    }

    said(entry("1", kAda, "Make it red"));
    said(entry("2", kBuilder, "Starting"));
    chat.show();
    said(entry("3", kBuilder, "Working"));
    chat.hide();
    said(entry("4", kBuilder, "Done"));

    assert.deepEqual(readChips(notifications), [
      "info Builder: Done",
      "info Builder: Starting"
    ]);
    assert.deepEqual(
      chat.groups.flatMap((group) => group.entries.map(({ text }) => text)),
      ["Make it red", "Starting", "Working", "Done"]
    );
  });

  test("groups a sender's consecutive messages until another speaks or five minutes pass", () => {
    const room = new ChatRoom();
    using chat = chatIn(room);
    const minute = 60_000;

    room.receive({
      type: AGENT_CHAT_HISTORY,
      messages: [
        entry("1", kAda, "Add a tower", 0),
        entry("2", kAda, "Make it red", minute),
        entry("3", kBuilder, "Starting", 2 * minute),
        entry("4", kBuilder, "Placed the base", 3 * minute),
        entry("5", kBuilder, "Done", 8 * minute),
        entry("6", kAda, "Thanks", 9 * minute)
      ]
    });

    assert.deepEqual(
      chat.groups.map(({ agent, entries }) => [agent, entries.map(({ id }) => id).join()]),
      [[false, "1,2"], [true, "3,4"], [true, "5"], [false, "6"]]
    );
  });

  test("shows a bridge's state and the owner's name, and gives its controls to the owner only", () => {
    const room = new ChatRoom();
    using chat = chatIn(room);
    const presence = { [AGENT_BRIDGE_PRESENCE_KEY]: kRunningBridge };

    room.addPeer("ada-2", { profile: kAda });
    room.addPeer("builder-mcp", { profile: kBuilder });
    room.addPeer("builder-bridge", { profile: kBuilder, presence });
    room.addPeer("helper-bridge", { profile: kBobHelper, presence });

    assert.deepEqual(
      chat.agents.map(({ ownerName, bridge, controls }) => [
        ownerName,
        bridge?.clientId,
        controls?.clientId
      ]),
      [
        ["Ada", "builder-bridge", "builder-bridge"],
        [null, "helper-bridge", undefined]
      ]
    );
    assert.equal(chat.stopOwnBridges(), 1);
    assert.deepEqual(room.sent, [
      { type: AGENT_CHAT_CANCEL, bridgeClientId: "builder-bridge" }
    ]);
    room.patchPeerPresence("builder-bridge", {
      [AGENT_BRIDGE_PRESENCE_KEY]: { ...kRunningBridge, turn: "idle" }
    });
    assert.equal(chat.stopOwnBridges(), 0);
  });

  test("lets only a role that writes in the chat send", () => {
    using writer = chatIn(new ChatRoom());
    using reader = chatIn(new ChatRoom(kAda, "read"));

    assert.deepEqual([writer.canSay, reader.canSay], [true, false]);
  });
});
