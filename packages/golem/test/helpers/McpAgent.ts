// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Client } from "@modelcontextprotocol/client";
import {
  InMemoryTransport,
  type CallToolResult
} from "@modelcontextprotocol/server";

// Import Internal Dependencies
import {
  GolemMcpServer,
  type GolemMcpServerOptions
} from "#src/mcp/GolemMcpServer.ts";

export class McpAgent implements AsyncDisposable {
  static async connect(
    options: GolemMcpServerOptions
  ): Promise<McpAgent> {
    const server = new GolemMcpServer(options);
    const client = new Client({ name: "golem-test", version: "0.0.0" });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    await client.connect(clientSide);

    return new McpAgent(client, server);
  }

  static withoutStudio(
    options: GolemMcpServerOptions = {}
  ): Promise<McpAgent> {
    return McpAgent.connect({
      url: "http://127.0.0.1:9",
      token: "any",
      timeoutMs: 100,
      ...options
    });
  }

  readonly client: Client;

  #server: GolemMcpServer;

  constructor(
    client: Client,
    server: GolemMcpServer
  ) {
    this.client = client;
    this.#server = server;
  }

  async result(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<{ isError: boolean; text: string; content: CallToolResult["content"]; }> {
    const { isError = false, content } = await this.client.callTool({
      name,
      arguments: args
    }) as CallToolResult;
    const text = content.find((part) => part.type === "text")?.text ?? "";

    return { isError, text, content };
  }

  async call<T = unknown>(
    name: string,
    args?: Record<string, unknown>
  ): Promise<T> {
    const { isError, text } = await this.result(name, args);
    assert.ok(!isError, `${name} failed: ${text}`);

    return JSON.parse(text);
  }

  async error(
    name: string,
    args?: Record<string, unknown>
  ): Promise<string> {
    const { isError, text } = await this.result(name, args);
    assert.ok(isError, `${name} succeeded: ${text}`);

    return text;
  }

  async create(
    path: string
  ): Promise<string> {
    const { assetId } = await this.call<{ assetId: string; }>("catalog_create", { path });

    return assetId;
  }

  async intent<T = unknown>(
    assetId: string,
    intent: string,
    input?: Record<string, unknown>
  ): Promise<T> {
    const { result } = await this.call<{ result: T; }>("asset_intent", { assetId, intent, input });

    return result;
  }

  async read(
    uri: string
  ): Promise<string> {
    const { contents: [content] } = await this.client.readResource({ uri });
    assert.ok(content !== undefined && "text" in content);

    return content.text;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.client.close();
    await this.#server.close();
  }
}
