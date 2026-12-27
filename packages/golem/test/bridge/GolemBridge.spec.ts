// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  PermissionOption,
  RequestPermissionRequest,
  RequestPermissionResponse,
  ToolCall,
  ToolCallUpdate
} from "@agentclientprotocol/sdk";
import {
  AGENT_BRIDGE_OPTIONS_MAX_LENGTH,
  AGENT_BRIDGE_TITLE_MAX_LENGTH,
  AGENT_CHAT_TEXT_MAX_LENGTH,
  parseAgentBridgeState
} from "@jolly-pixel/server";
import type { AgentChatClient } from "@jolly-pixel/server/client";

// Import Internal Dependencies
import { GolemBridge } from "#src/bridge/GolemBridge.ts";
import { GolemTokenRefusedError } from "#src/peer/errors/GolemTokenRefusedError.ts";
import {
  FakeAgent,
  type FakeTurnScript
} from "../helpers/FakeAgent.ts";
import {
  STUDIO_SUITE,
  ServedStudio,
  peerNamed,
  until
} from "../helpers/ServedStudio.ts";

// CONSTANTS
const kOptions: PermissionOption[] = [
  { optionId: "allow", name: "Allow", kind: "allow_once" },
  { optionId: "reject", name: "Reject", kind: "reject_once" }
];
const kMcp = {
  command: "node",
  args: ["jolly-golem.js", "mcp", "--chat", "bridged"],
  env: { RUNTIME_SWITCH: "1" }
};
const kCodexApproval = { is_mcp_tool_approval: true };

async function openBridge(
  studio: ServedStudio,
  script: FakeTurnScript
) {
  const { token, value } = await studio.token("Alice");
  const agent = new FakeAgent(script);
  const owner = await studio.chat("Alice");
  const bridge = await GolemBridge.open({
    url: studio.url,
    token: value,
    agent: agent.stream(),
    mcp: kMcp
  });
  let lastAskedId: string | undefined;
  function state() {
    return parseAgentBridgeState(peerNamed(owner.room, "Builder")?.presence);
  }

  return {
    agent,
    owner,
    bridge,
    token,
    value,
    state,
    async asked(title: string) {
      await until(() => {
        const [pending] = state()?.permissions ?? [];

        return pending?.title === title && pending.id !== lastAskedId;
      });
      const { clientId } = peerNamed(owner.room, "Builder") ?? assert.fail("no bridge");
      const [request] = state()?.permissions ?? [];
      lastAskedId = request.id;

      return {
        clientId,
        request,
        answer: (chat: AgentChatClient, name: string) => chat.answer(
          clientId,
          request.id,
          request.options.find((option) => option.name === name)?.optionId ?? assert.fail(name)
        )
      };
    },
    idle: () => until(() => state()?.turn === "idle" && state()?.permissions.length === 0)
  };
}

function chosen(
  { outcome }: RequestPermissionResponse
): string {
  return outcome.outcome === "selected" ? outcome.optionId : outcome.outcome;
}

function claudeCall(
  server: string,
  tool: string
): ToolCallUpdate {
  const toolName = `mcp__${server}__${tool}`;

  return {
    toolCallId: toolName,
    title: toolName,
    _meta: { claudeCode: { toolName, mcpServer: { name: server, source: "config" } } }
  };
}

describe("GolemBridge", STUDIO_SUITE, () => {
  test("prompts the agent with its owner's messages and posts the replies in the chat", async() => {
    await using studio = await ServedStudio.open();
    const other = await studio.chat("Bob");
    const long = "a".repeat(AGENT_CHAT_TEXT_MAX_LENGTH - 10);
    const { agent, owner, bridge, state, value } = await openBridge(studio, async(turn) => {
      if (turn.text === "Fail") {
        throw new Error("out of tokens");
      }
      await turn.say("On ");
      await turn.say("it.");
      await turn.update({ sessionUpdate: "tool_call", toolCallId: "1", title: "scene_add_actors" });
      await until(() => state()?.tool === "scene_add_actors");
      await turn.update({ sessionUpdate: "tool_call_update", toolCallId: "1", title: "Adding" });
      await until(() => state()?.tool === "Adding" && state()?.turn === "running");
      await turn.say(`${long}\n${"b".repeat(AGENT_CHAT_TEXT_MAX_LENGTH + 1)}`);
    });
    await using _bridge = bridge;

    await other.say("Delete everything");
    await owner.say("Build a tower");
    await owner.say("Fail");
    await until(() => owner.messages.length === 8 && state()?.turn === "idle");

    assert.deepEqual(owner.messages.map(({ username, text }) => [username, text]).toSpliced(7), [
      ["Bob", "Delete everything"],
      ["Alice", "Build a tower"],
      ["Alice", "Fail"],
      ["Builder", "On it."],
      ["Builder", long],
      ["Builder", "b".repeat(AGENT_CHAT_TEXT_MAX_LENGTH)],
      ["Builder", "b"]
    ]);
    assert.match(owner.messages[7].text, /^The agent failed: /);
    assert.equal(state()?.tool, undefined);
    assert.deepEqual(agent.prompts, ["Build a tower", "Fail"]);
    assert.deepEqual(agent.mcpServers, [{
      name: "jollypixel",
      ...kMcp,
      env: [
        { name: "RUNTIME_SWITCH", value: "1" },
        { name: "JOLLY_STUDIO_URL", value: studio.url.href },
        { name: "JOLLY_GOLEM_TOKEN", value }
      ]
    }]);
  });

  test("asks its owner before a tool runs, ignoring answers and stops from anyone else", async() => {
    await using studio = await ServedStudio.open();
    const other = await studio.chat("Bob");
    const answers: string[] = [];
    const title = "x".repeat(AGENT_BRIDGE_TITLE_MAX_LENGTH + 1);
    const { owner, bridge, asked, idle } = await openBridge(studio, async(turn) => {
      for (const options of [
        [],
        Array.from({ length: AGENT_BRIDGE_OPTIONS_MAX_LENGTH + 1 }, () => kOptions[0]),
        kOptions
      ]) {
        answers.push(chosen(await turn.ask({ toolCall: { toolCallId: "1", title }, options })));
      }
    });
    await using _bridge = bridge;

    await owner.say("Install the dependencies");
    const { clientId, answer } = await asked(`${title.slice(2)}…`);
    assert.deepEqual(answers, ["cancelled", "cancelled"]);
    answer(other, "Allow");
    other.cancel(clientId);
    await other.say("Too slow");
    await until(() => owner.messages.at(-1)?.text === "Too slow");
    answer(owner, "Reject");
    await idle();

    assert.deepEqual(answers, ["cancelled", "cancelled", "reject"]);
    await owner.say("Again");
    await asked(`${title.slice(2)}…`);
    await bridge.close();
    await until(() => peerNamed(owner.room, "Builder") === undefined);
    assert.equal(owner.messages.at(-1)?.text, "Again");
  });

  test("on its owner's stop, cancels the turn, its pending request and the queued messages", async() => {
    await using studio = await ServedStudio.open();
    const answers: string[] = [];
    const { agent, owner, bridge, token, asked, idle } = await openBridge(studio, async(turn) => {
      answers.push(chosen(await turn.ask({
        toolCall: { toolCallId: "1", title: "Delete the build folder" },
        options: kOptions
      })));
      await agent.cancelled.promise;
    });
    await using _bridge = bridge;

    await owner.say("Clean up");
    const { clientId } = await asked("Delete the build folder");
    await owner.say("Then rebuild");
    owner.cancel(clientId);
    await idle();

    assert.deepEqual(answers, ["cancelled"]);
    assert.deepEqual(agent.prompts, ["Clean up"]);
    await studio.revoke("Alice", token.id);
    await assert.rejects(bridge.closed, GolemTokenRefusedError);
  });

  test("runs the golem's own tools unasked, except scripts, restores and unnamed tools", async() => {
    await using studio = await ServedStudio.open();
    const unnamed = {
      toolCallId: "unnamed",
      title: "Read",
      rawInput: { tool: "asset_read" },
      _meta: { claudeCode: { mcpServer: { name: "jollypixel" } } }
    };
    function codexCall(
      server: string,
      tool: string,
      approval = true
    ) {
      return {
        announced: {
          toolCallId: `codex-${tool}`,
          title: `MCP ${tool} on ${server}`,
          rawInput: { server, tool, arguments: {} }
        },
        request: {
          ...(approval ? { _meta: kCodexApproval } : {}),
          toolCall: { toolCallId: `codex-${tool}` }
        }
      };
    }
    const cases: {
      announced?: ToolCall;
      request: Pick<RequestPermissionRequest, "toolCall" | "_meta">;
      asks: string | null;
    }[] = [
      { request: { toolCall: claudeCall("jollypixel", "asset_apply") }, asks: null },
      { ...codexCall("jollypixel", "asset_apply"), asks: null },
      { ...codexCall("jollypixel", "asset_read", false), asks: "Use a tool" },
      { ...codexCall("github", "asset_close"), asks: "Use a tool" },
      { ...codexCall("jollypixel", "catalog_restore"), asks: "Use a tool" },
      { request: { toolCall: claudeCall("github", "call") }, asks: "mcp__github__call" },
      {
        request: { toolCall: claudeCall("jollypixel", "script_run") },
        asks: "mcp__jollypixel__script_run"
      },
      { request: { toolCall: unnamed }, asks: "Read" }
    ];
    const answers: string[] = [];
    const { owner, bridge, asked, idle } = await openBridge(studio, async(turn) => {
      for (const { announced, request } of cases) {
        if (announced !== undefined) {
          await turn.update({ sessionUpdate: "tool_call", ...announced });
        }
        answers.push(chosen(await turn.ask({ ...request, options: kOptions })));
      }
    });
    await using _bridge = bridge;

    await owner.say("Edit the map");
    for (const [index, { asks }] of cases.entries()) {
      if (asks !== null) {
        await until(() => answers.length === index);
        (await asked(asks)).answer(owner, "Reject");
        await until(() => answers.length > index);
      }
    }
    await idle();

    assert.deepEqual(answers, cases.map(({ asks }) => (asks === null ? "allow" : "reject")));
  });
});
