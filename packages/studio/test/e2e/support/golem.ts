// Import Third-party Dependencies
import type { APIRequestContext } from "@playwright/test";
import { DEFAULT_WEBSOCKET_PATH } from "@jolly-pixel/network";
import {
  Client,
  connectWebSocket
} from "@jolly-pixel/network/client";
import {
  GOLEM_TOKENS_URL_PATH,
  createdAgentTokenReplySchema
} from "@jolly-pixel/server";

export async function agentClient(
  request: APIRequestContext,
  baseURL: string,
  name: string
): Promise<Client> {
  const response = await request.post(GOLEM_TOKENS_URL_PATH, {
    data: { name }
  });
  const { value } = createdAgentTokenReplySchema.parse(await response.json());
  const socketUrl = new URL(DEFAULT_WEBSOCKET_PATH, baseURL);
  socketUrl.protocol = "ws:";

  return new Client({
    reconnect: false,
    socket: () => connectWebSocket({
      url: socketUrl.href,
      credential: value
    })
  });
}
