// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MESSAGE_EVENT } from "@jolly-pixel/network";
import type {
  Client,
  RoomRejectionEvent
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { AgentChatClient } from "#src/golem/AgentChatClient.ts";
import {
  AGENT_CHAT_ANSWER,
  AGENT_CHAT_ANSWERED,
  AGENT_CHAT_CANCELLED,
  AGENT_CHAT_HISTORY_LENGTH,
  AGENT_CHAT_SAY,
  AGENT_CHAT_TEXT_MAX_LENGTH,
  type AgentBridgeControl,
  type AgentChatCommand
} from "#src/golem/chat.ts";
import { AgentChatRefusedError } from "#src/golem/errors/AgentChatRefusedError.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";
import { StudioClients } from "../../helpers/StudioClients.ts";

// CONSTANTS
const kTimeoutMs = 10_000;

function joinChat(
  client: Client
): Promise<AgentChatClient> {
  return AgentChatClient.connect(client, {
    timeoutMs: kTimeoutMs
  });
}

function sendForged(
  chat: AgentChatClient,
  command: AgentChatCommand,
  identity: Record<string, string>
): void {
  chat.room.send({
    ...command,
    ...identity
  });
}

describe("AgentChatExtension", { timeout: kTimeoutMs }, () => {
  test("names each author from its connection, not from the message", async() => {
    await using backend = await serveBackend();
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn("Alice");
    const builder = await clients.token(alice, "Builder");
    const aliceChat = await joinChat(clients.person(alice));
    const agentChat = await joinChat(clients.holder(builder.value));
    const heard = Promise.withResolvers<void>();
    agentChat.subscribe(() => heard.resolve());

    sendForged(aliceChat, {
      type: AGENT_CHAT_SAY,
      text: "Build a tower"
    }, {
      username: "Mallory",
      via: "golem"
    });
    await heard.promise;
    await agentChat.say("On it", { assetId: "map-overworld" });

    assert.deepEqual(
      agentChat.messages.map(({ username, peerId, via, assetId, text }) => [
        username,
        peerId,
        via,
        assetId,
        text
      ]),
      [
        ["Alice", alice.account.id, undefined, undefined, "Build a tower"],
        ["Builder", builder.token.id, "golem", "map-overworld", "On it"]
      ]
    );
  });

  test("replays the last messages to a client that joins later", async() => {
    await using backend = await serveBackend();
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn("Alice");
    const agentChat = await joinChat(clients.holder((await clients.token(alice)).value));
    await Promise.all(Array.from(
      { length: AGENT_CHAT_HISTORY_LENGTH + 1 },
      (_, index) => agentChat.say(`step ${index + 1}`)
    ));

    const { messages } = await joinChat(clients.person(alice));

    assert.equal(messages.length, AGENT_CHAT_HISTORY_LENGTH);
    assert.equal(messages.at(0)?.text, "step 2");
    assert.equal(messages.at(-1)?.text, `step ${AGENT_CHAT_HISTORY_LENGTH + 1}`);
  });

  test("routes answers and cancels to the named bridge only, signed by their sender", async() => {
    await using backend = await serveBackend();
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn("Alice");
    const bob = await backend.signedIn("Bob");
    const builder = await clients.token(alice, "Builder");
    const bridge = await joinChat(clients.holder(builder.value));
    const bystander = await joinChat(clients.holder(builder.value));
    const owner = await joinChat(clients.person(alice));
    const other = await joinChat(clients.person(bob));
    const controls: AgentBridgeControl[] = [];
    const strayed: AgentBridgeControl[] = [];
    const answered = Promise.withResolvers<void>();
    const cancelled = Promise.withResolvers<void>();
    bridge.subscribeControls((control) => {
      controls.push(control);
      (control.type === AGENT_CHAT_CANCELLED ? cancelled : answered).resolve();
    });
    bystander.subscribeControls((control) => strayed.push(control));
    const bridgeClientId = bridge.room.clientId ?? assert.fail();

    owner.answer(bridgeClientId, "request-1", "allow");
    await answered.promise;
    sendForged(other, {
      type: AGENT_CHAT_ANSWER,
      bridgeClientId,
      requestId: "request-2",
      optionId: "allow"
    }, {
      peerId: alice.account.id
    });
    other.cancel(bridgeClientId);
    await cancelled.promise;

    const fromBob = {
      clientId: other.room.clientId,
      peerId: bob.account.id
    };
    assert.deepEqual(controls, [
      {
        type: AGENT_CHAT_ANSWERED,
        clientId: owner.room.clientId,
        peerId: alice.account.id,
        requestId: "request-1",
        optionId: "allow"
      },
      {
        type: AGENT_CHAT_ANSWERED,
        ...fromBob,
        requestId: "request-2",
        optionId: "allow"
      },
      {
        type: AGENT_CHAT_CANCELLED,
        ...fromBob
      }
    ]);
    assert.deepEqual(strayed, []);
  });

  test("refuses a message from a role that only reads, or longer than the text limit", async() => {
    await using backend = await serveBackend({
      defaultRole: "spectator"
    });
    using clients = new StudioClients(backend);
    const alice = await joinChat(clients.person(await backend.signedIn("Alice")));
    const bob = await backend.signedIn("Bob");
    const reader = await joinChat(clients.holder((await clients.token(bob)).value));
    const refused = Promise.withResolvers<RoomRejectionEvent>();
    alice.room.on("error", refused.resolve);

    await assert.rejects(reader.say("Hello"), AgentChatRefusedError);
    assert.equal(reader.room.can(AGENT_CHAT_SAY), "read");

    const text = "x".repeat(AGENT_CHAT_TEXT_MAX_LENGTH + 1);
    await assert.rejects(alice.say(text), AgentChatRefusedError);
    alice.room.send({
      type: AGENT_CHAT_SAY,
      text
    });
    assert.equal((await refused.promise).event, MESSAGE_EVENT);
  });
});
