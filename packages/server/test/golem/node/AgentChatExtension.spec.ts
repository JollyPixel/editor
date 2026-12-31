// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  MESSAGE_EVENT,
  type PeerMetadata
} from "@jolly-pixel/network";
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
  AGENT_BRIDGE_TITLE_MAX_LENGTH,
  parseAgentBridgeState,
  parseAgentChatActivity,
  type AgentBridgeControl,
  type AgentBridgeState,
  type AgentChatActivity,
  type AgentChatCommand
} from "#src/golem/chat.ts";
import { GOLEM_ASSET_ID_MAX_LENGTH } from "#src/golem/assetIdSchema.ts";
import { AgentChatRefusedError } from "#src/golem/errors/AgentChatRefusedError.ts";
import { AgentChatUnavailableError } from "#src/golem/errors/AgentChatUnavailableError.ts";
import {
  SHARES_URL_PATH,
  createdShareReplySchema
} from "#src/shares/api.ts";
import { sendJson } from "../../helpers/requests.ts";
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

  test("publishes a bridge's state and activity to its peers, refusing an invalid state", async() => {
    await using backend = await serveBackend();
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn("Alice");
    const bridge = await joinChat(clients.holder((await clients.token(alice)).value));
    const owner = await joinChat(clients.person(alice));
    const state: AgentBridgeState = {
      turn: "running",
      tool: "asset_apply",
      permissions: []
    };
    const activity: AgentChatActivity = {
      label: "Building",
      assetId: "map-overworld"
    };
    const published = Promise.withResolvers<void>();
    function presence(): PeerMetadata | undefined {
      return owner.room.peers.get(bridge.room.clientId ?? "")?.presence;
    }
    owner.room.on("peer-presence", () => {
      if (parseAgentChatActivity(presence()) !== null) {
        published.resolve();
      }
    });

    assert.throws(
      () => bridge.publishBridge({ ...state, tool: "x".repeat(AGENT_BRIDGE_TITLE_MAX_LENGTH + 1) }),
      AgentChatRefusedError
    );
    bridge.publishBridge(state);
    bridge.publishActivity(activity);
    await published.promise;

    assert.deepEqual(parseAgentBridgeState(presence()), state);
    assert.deepEqual(parseAgentChatActivity(presence()), activity);
    assert.equal(parseAgentBridgeState(undefined), null);
  });

  test("gives up a join that is refused, late or aborted, and a message once disposed", async() => {
    await using backend = await serveBackend();
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn("Alice");
    const response = await sendJson(alice, new URL(SHARES_URL_PATH, backend.url), {
      assetId: "map-overworld",
      lifetime: "1d"
    });
    const { link } = createdShareReplySchema.parse(await response.json());
    const reason = new Error("the studio closed");
    const aborted = new AbortController();

    await assert.rejects(joinChat(clients.holder(link.token)), AgentChatRefusedError);
    await assert.rejects(
      AgentChatClient.connect(clients.person(alice), { timeoutMs: 0 }),
      AgentChatUnavailableError
    );
    const joining = AgentChatClient.connect(clients.person(alice), {
      timeoutMs: kTimeoutMs,
      signal: aborted.signal
    });
    aborted.abort(reason);
    await assert.rejects(joining, reason);

    const chat = await joinChat(clients.person(alice));
    const said = chat.say("Hello");
    chat[Symbol.dispose]();
    await assert.rejects(said, /the chat was closed/);
  });

  test("refuses a message from a role that only reads, or past the text and asset id limits", async() => {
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
    await assert.rejects(
      alice.say("Hello", { assetId: "x".repeat(GOLEM_ASSET_ID_MAX_LENGTH + 1) }),
      AgentChatRefusedError
    );
    alice.room.send({
      type: AGENT_CHAT_SAY,
      text
    });
    assert.equal((await refused.promise).event, MESSAGE_EVENT);
  });
});
