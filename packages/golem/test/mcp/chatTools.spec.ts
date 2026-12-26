// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { McpAgent } from "../helpers/McpAgent.ts";
import {
  STUDIO_SUITE,
  ServedStudio,
  peerNamed,
  until
} from "../helpers/ServedStudio.ts";

async function heard(
  agent: McpAgent,
  timeoutMs = 0
): Promise<string[][]> {
  const messages = await agent.call<{ username: string; text: string; }[]>("chat_next", { timeoutMs });

  return messages.map(({ username, text }) => [username, text]);
}

describe("chat tools", STUDIO_SUITE, () => {
  test("hear what people wrote before the first call or while waiting, and answer them", async() => {
    await using studio = await ServedStudio.open();
    const agent = await studio.mcp("Alice");
    const helper = await studio.golem("Alice", "Helper");
    const person = await studio.chat("Alice");
    await until(() => peerNamed(person.room, "Builder") !== undefined);

    await person.say("Add a tower");
    await person.say("Make it red");
    await helper.chat.say("I can help");
    await agent.call("chat_say", { text: "On it", assetId: "forest" });

    assert.deepEqual(await heard(agent), [["Alice", "Add a tower"], ["Alice", "Make it red"]]);
    assert.deepEqual(await heard(agent), []);
    const next = heard(agent, 15_000);
    await person.say("Are you there?");
    assert.deepEqual(await next, [["Alice", "Are you there?"]]);
    assert.deepEqual(
      person.messages.map(({ via, text, assetId }) => [via, text, assetId]).slice(2, 4),
      [["golem", "I can help", undefined], ["golem", "On it", "forest"]]
    );
  });

  test("push the owner's messages as Claude channel events, leaving the others to chat_next", async() => {
    await using studio = await ServedStudio.open();
    const agent = await studio.mcp("Alice", { chat: "channel" });
    const pushed: unknown[] = [];
    agent.client.fallbackNotificationHandler = async({ method, params }) => {
      if (method === "notifications/claude/channel") {
        pushed.push(params);
      }
    };
    const owner = await studio.chat("Alice");
    const other = await studio.chat("Bob");
    await until(() => peerNamed(owner.room, "Builder") !== undefined);

    await other.say("Make it red");
    await owner.say("Add a tower", { assetId: "forest" });
    await owner.say("Now");
    await until(() => pushed.length === 2);

    assert.deepEqual(agent.client.getServerCapabilities()?.experimental, { "claude/channel": {} });
    assert.deepEqual(pushed, [
      { content: "Add a tower", meta: { username: "Alice", asset_id: "forest" } },
      { content: "Now", meta: { username: "Alice" } }
    ]);
    assert.deepEqual(await heard(agent), [["Bob", "Make it red"]]);
  });

  test("are left to the bridge when bridged", async() => {
    for (const [chat, expected] of [
      ["standalone", ["chat_next", "chat_say"]],
      ["bridged", []]
    ] as const) {
      await using agent = await McpAgent.withoutStudio({ chat });
      const { tools } = await agent.client.listTools();
      const names = tools.map(({ name }) => name).filter((name) => name.startsWith("chat_"));

      assert.deepEqual(names.sort(), expected, chat);
    }
  });
});
