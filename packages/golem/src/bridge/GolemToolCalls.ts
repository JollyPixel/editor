// Import Third-party Dependencies
import type {
  RequestPermissionRequest,
  ToolCall,
  ToolCallUpdate
} from "@agentclientprotocol/sdk";
import * as z from "zod";

// Import Internal Dependencies
import { GOLEM_MCP_SERVER_NAME } from "../mcp/GolemMcpServer.ts";
import { CATALOG_RESTORE_TOOL } from "../mcp/tools/catalog.ts";
import { SCRIPT_RUN_TOOL } from "../mcp/tools/script.ts";

// CONSTANTS
const kClaudeToolPrefix = `mcp__${GOLEM_MCP_SERVER_NAME}__`;
const kOwnerApprovedTools: ReadonlySet<string> = new Set([
  SCRIPT_RUN_TOOL,
  CATALOG_RESTORE_TOOL
]);
const kClaudeMetaSchema = z.object({
  claudeCode: z.object({
    mcpServer: z.object({
      name: z.string()
    }).optional(),
    toolName: z.string().optional()
  })
});
const kCodexApprovalSchema = z.object({
  is_mcp_tool_approval: z.literal(true)
});
const kCodexInputSchema = z.object({
  server: z.string().optional(),
  serverName: z.string().optional(),
  tool: z.string().optional()
}).catch({});

interface McpToolRef {
  server: string | null;
  tool: string | null;
}

export class GolemToolCalls {
  #refs = new Map<string, McpToolRef>();

  record(
    toolCall: ToolCall | ToolCallUpdate
  ): void {
    this.#refs.set(toolCall.toolCallId, this.#known(toolCall, toolRef(toolCall)));
  }

  runsUnasked(
    request: RequestPermissionRequest
  ): boolean {
    const announced = toolRef(request.toolCall);
    if (
      announced.server === null &&
      !kCodexApprovalSchema.safeParse(request._meta).success
    ) {
      return false;
    }

    const { server, tool } = this.#known(request.toolCall, announced);

    return server === GOLEM_MCP_SERVER_NAME &&
      tool !== null &&
      !kOwnerApprovedTools.has(tool);
  }

  clear(): void {
    this.#refs.clear();
  }

  #known(
    toolCall: ToolCall | ToolCallUpdate,
    ref: McpToolRef
  ): McpToolRef {
    const recorded = this.#refs.get(toolCall.toolCallId);

    return {
      server: ref.server ?? recorded?.server ?? null,
      tool: ref.tool ?? recorded?.tool ?? null
    };
  }
}

function toolRef(
  toolCall: ToolCall | ToolCallUpdate
): McpToolRef {
  const claude = kClaudeMetaSchema.safeParse(toolCall._meta);
  if (claude.success) {
    const { mcpServer, toolName } = claude.data.claudeCode;

    return {
      server: mcpServer?.name ?? null,
      tool: golemToolName(toolName ?? toolCall.title)
    };
  }

  const input = kCodexInputSchema.parse(toolCall.rawInput);

  return {
    server: input.server ?? input.serverName ?? null,
    tool: input.tool ?? golemToolName(toolCall.title)
  };
}

function golemToolName(
  name: string | null | undefined
): string | null {
  return name?.startsWith(kClaudeToolPrefix) ?
    name.slice(kClaudeToolPrefix.length) :
    null;
}
