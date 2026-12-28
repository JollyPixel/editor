// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AGENT_BRIDGE_PRESENCE_KEY,
  AGENT_CHAT_ANSWER,
  AGENT_CHAT_CANCEL,
  AGENT_CHAT_SAY,
  type AgentBridgeState
} from "@jolly-pixel/server";
import { AgentChatClient } from "@jolly-pixel/server/client";

// Import Internal Dependencies
import { StudioAgentChat } from "../../../src/golem/StudioAgentChat.ts";
import { GolemChatPane } from "../../../src/shell/golem/GolemChatPane.ts";
import {
  ADA,
  ChatRoom
} from "../../helpers/chatRoom.ts";
import {
  mount,
  readText,
  settle
} from "../../helpers/elements.ts";
import { notificationQueue } from "../../helpers/notifications.ts";

// CONSTANTS
const kBridge: AgentBridgeState = {
  turn: "running",
  tool: "Run pnpm install",
  permissions: [{
    id: "ask-1",
    title: "Run pnpm install?",
    options: [
      { optionId: "yes", name: "Allow", kind: "allow_once" },
      { optionId: "no", name: "Deny", kind: "reject_once" }
    ]
  }]
};

async function chatPane(
  room: ChatRoom
) {
  const chat = new StudioAgentChat(new AgentChatClient(room), notificationQueue(), {
    disconnect: async() => undefined
  });
  chat.show();
  const pane = await mount(Object.assign(new GolemChatPane(), { chat }));

  return {
    ...pane,
    chat,
    async write(
      text: string
    ): Promise<void> {
      const prompt = pane.find("textarea");
      Reflect.set(prompt, "value", text);
      prompt.dispatchEvent(new Event("input"));
      await pane.element.updateComplete;
    }
  };
}

describe("GolemChatPane", () => {
  test("sends the prompt on Enter, keeping it when the room refuses", async() => {
    const room = new ChatRoom();
    using pane = await chatPane(room);
    assert.match(pane.text(".notice"), /No agent is connected/);

    await pane.write("  Build a tower  ");
    pane.find("textarea").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));

    await pane.element.updateComplete;
    assert.partialDeepStrictEqual(room.sent.at(-1), { text: "Build a tower" });
    assert.equal(Reflect.get(pane.find("textarea"), "value"), "");

    room.deny(AGENT_CHAT_SAY);
    await settle(pane.element);
    assert.equal(Reflect.get(pane.find("textarea"), "value"), "Build a tower");
    assert.equal(pane.all("[role=alert]").length, 1);
  });

  test("answers the permission its own agent asks for, and stops its turn", async() => {
    const room = new ChatRoom();
    using pane = await chatPane(room);
    room.addPeer("builder", {
      profile: {
        username: "Builder",
        peerId: "token-1",
        via: "golem",
        ownerId: ADA.peerId
      },
      presence: { [AGENT_BRIDGE_PRESENCE_KEY]: kBridge }
    });
    await pane.element.updateComplete;
    assert.equal(pane.text(".status"), "Run pnpm install");
    assert.equal(pane.text(".card .text"), "Run pnpm install?");
    assert.deepEqual(pane.all(".options jolly-button").map(readText), ["Allow", "Deny"]);

    await pane.click(".options jolly-button");
    await pane.click("[icon=stop]");

    assert.deepEqual(room.sent, [
      {
        type: AGENT_CHAT_ANSWER,
        bridgeClientId: "builder",
        requestId: "ask-1",
        optionId: "yes"
      },
      {
        type: AGENT_CHAT_CANCEL,
        bridgeClientId: "builder"
      }
    ]);
  });

  test("lets a role that cannot write only read, and hides on request", async() => {
    using pane = await chatPane(new ChatRoom(ADA, "read"));
    assert.equal(pane.all("form").length, 0);

    await pane.click("[icon=close]");
    assert.ok(pane.element.hidden);
  });
});
