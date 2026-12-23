// Import Node.js Dependencies
import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import { text } from "node:stream/consumers";

// Import Internal Dependencies
import type { AssetStaticHandler } from "#src/node.ts";

export interface CapturedResponse {
  status: number | undefined;
  headers: http.IncomingHttpHeaders;
  body: string;
  nexted: boolean;
}

export async function send(
  handler: AssetStaticHandler,
  path: string,
  options: Pick<http.RequestOptions, "method" | "headers"> = {}
): Promise<CapturedResponse> {
  let nexted = false;
  const server = http.createServer((request, response) => {
    handler(request, response, () => {
      nexted = true;
      response.end();
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const address = server.address();
    assert.ok(address !== null && typeof address === "object");
    const request = http.request({
      ...options,
      host: "127.0.0.1",
      port: address.port,
      path
    });
    request.end();
    const [response]: http.IncomingMessage[] = await once(request, "response");

    return {
      status: response.statusCode,
      headers: response.headers,
      body: await text(response),
      nexted
    };
  }
  finally {
    server.closeAllConnections();
    server.close();
  }
}
