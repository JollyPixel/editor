// Import Third-party Dependencies
import * as acp from "@agentclientprotocol/sdk";

// CONSTANTS
const kSessionId = "fake-session";

export type FakeTurnScript = (
  turn: FakeTurn
) => Promise<unknown>;

export class FakeTurn {
  readonly text: string;

  #client: acp.AgentContext;

  constructor(
    text: string,
    client: acp.AgentContext
  ) {
    this.text = text;
    this.#client = client;
  }

  say(
    text: string
  ): Promise<void> {
    return this.update({
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text }
    });
  }

  ask(
    request: Omit<acp.RequestPermissionRequest, "sessionId">
  ): Promise<acp.RequestPermissionResponse> {
    return this.#client.request(acp.methods.client.session.requestPermission, {
      sessionId: kSessionId,
      ...request
    });
  }

  update(
    update: acp.SessionUpdate
  ): Promise<void> {
    return this.#client.notify(acp.methods.client.session.update, {
      sessionId: kSessionId,
      update
    });
  }
}

export class FakeAgent {
  readonly app: acp.AgentApp;
  readonly prompts: string[] = [];
  readonly cancelled = Promise.withResolvers<void>();
  mcpServers: acp.McpServer[] = [];

  constructor(
    script: FakeTurnScript
  ) {
    this.app = acp.agent({ name: "fake-agent" })
      .onRequest(acp.methods.agent.initialize, () => {
        return { protocolVersion: acp.PROTOCOL_VERSION, agentCapabilities: {} };
      })
      .onRequest(acp.methods.agent.session.new, ({ params }) => {
        this.mcpServers = params.mcpServers;

        return { sessionId: kSessionId };
      })
      .onRequest(acp.methods.agent.session.prompt, async({ params, client }) => {
        const [block] = params.prompt;
        const text = block.type === "text" ? block.text : "";
        this.prompts.push(text);
        await script(new FakeTurn(text, client));

        return { stopReason: "end_turn" };
      })
      .onNotification(acp.methods.agent.session.cancel, () => this.cancelled.resolve());
  }

  stream(): acp.Stream {
    const toAgent = new TransformStream<acp.AnyMessage, acp.AnyMessage>();
    const toClient = new TransformStream<acp.AnyMessage, acp.AnyMessage>();
    this.app.connect({ writable: toClient.writable, readable: toAgent.readable });

    return { writable: toAgent.writable, readable: toClient.readable };
  }
}
