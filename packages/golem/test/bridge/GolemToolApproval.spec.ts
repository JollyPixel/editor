// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  RequestPermissionResponse,
  ToolCallUpdate
} from "@agentclientprotocol/sdk";

// Import Internal Dependencies
import {
  BridgeStudio,
  PERMISSION_OPTIONS,
  optionNamed
} from "../helpers/BridgeStudio.ts";
import { FakeAgent } from "../helpers/FakeAgent.ts";
import {
  STUDIO_SUITE_TIMEOUT_MS,
  serveStudio
} from "../helpers/studio.ts";

function mcpCall(
  toolCallId: string,
  server: string,
  tool = "call"
): ToolCallUpdate {
  return {
    toolCallId,
    title: `mcp__${server}__${tool}`,
    _meta: {
      claudeCode: {
        toolName: `mcp__${server}__${tool}`,
        mcpServer: {
          name: server,
          source: "config"
        }
      }
    }
  };
}

describe("GolemBridge golem tool approval", { timeout: STUDIO_SUITE_TIMEOUT_MS }, () => {
  test("allows calls to the golem's own MCP server without asking its owner", async() => {
    await using backend = await serveStudio();
    using studio = await BridgeStudio.open(backend);
    const responses: RequestPermissionResponse[] = [];
    await using _bridge = await studio.bridge(new FakeAgent(async(turn) => {
      responses.push(await turn.ask({
        toolCall: mcpCall("claude-1", "jollypixel"),
        options: PERMISSION_OPTIONS
      }));
      await turn.startTool({
        toolCallId: "codex-1",
        title: "MCP asset_apply on jollypixel",
        rawInput: {
          server: "jollypixel",
          tool: "asset_apply",
          arguments: {}
        }
      });
      responses.push(await turn.ask({
        _meta: {
          is_mcp_tool_approval: true
        },
        toolCall: {
          toolCallId: "codex-1"
        },
        options: PERMISSION_OPTIONS
      }));
      responses.push(await turn.ask({
        toolCall: mcpCall("claude-2", "github"),
        options: PERMISSION_OPTIONS
      }));

      return "end_turn";
    }).stream());

    await studio.owner.chat.say("Edit the map");
    const { bridgeClientId, request } = await studio.pendingPermission();
    studio.owner.chat.answer(bridgeClientId, request.id, optionNamed(request, "Reject"));
    await studio.untilIdle();

    assert.equal(request.title, "mcp__github__call");
    assert.deepEqual(
      responses.map(({ outcome }) => (
        outcome.outcome === "selected" ? outcome.optionId : outcome.outcome
      )),
      ["allow", "allow", "reject"]
    );
  });

  test("asks its owner before the golem runs a script, restores a tag or a tool it cannot name", async() => {
    await using backend = await serveStudio();
    using studio = await BridgeStudio.open(backend);
    const titles: string[] = [];
    await using _bridge = await studio.bridge(new FakeAgent(async(turn) => {
      await turn.ask({
        toolCall: mcpCall("claude-1", "jollypixel", "script_run"),
        options: PERMISSION_OPTIONS
      });
      await turn.ask({
        toolCall: {
          ...mcpCall("claude-2", "jollypixel", "asset_read"),
          title: "Read",
          rawInput: {
            assetId: "a",
            tool: "asset_read"
          },
          _meta: {
            claudeCode: {
              mcpServer: {
                name: "jollypixel"
              }
            }
          }
        },
        options: PERMISSION_OPTIONS
      });
      await turn.startTool({
        toolCallId: "codex-1",
        title: "MCP catalog_restore on jollypixel",
        rawInput: {
          server: "jollypixel",
          tool: "catalog_restore",
          arguments: {}
        }
      });
      await turn.ask({
        _meta: {
          is_mcp_tool_approval: true
        },
        toolCall: {
          toolCallId: "codex-1"
        },
        options: PERMISSION_OPTIONS
      });

      return "end_turn";
    }).stream());

    await studio.owner.chat.say("Generate the terrain");
    const answered = new Set<string>();
    for (let asked = 0; asked < 3; asked++) {
      const { bridgeClientId, request } = await studio.pendingPermission(answered);
      answered.add(request.id);
      titles.push(request.title);
      studio.owner.chat.answer(bridgeClientId, request.id, optionNamed(request, "Reject"));
    }
    await studio.untilIdle();

    assert.deepEqual(titles, [
      "mcp__jollypixel__script_run",
      "Read",
      "Use a tool"
    ]);
  });
});
