// Import Node.js Dependencies
import { once } from "node:events";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse
} from "node:http";
import type { AddressInfo } from "node:net";

// CONSTANTS
export const PASSED_ON_STATUS = 418;

export interface TestHttpServer extends AsyncDisposable {
  readonly origin: string;
}

export async function serveHandler(
  handler: (
    request: IncomingMessage,
    response: ServerResponse,
    next: () => void
  ) => void
): Promise<TestHttpServer> {
  const server = createServer((request, response) => {
    handler(request, response, () => {
      response.statusCode = PASSED_ON_STATUS;
      response.end();
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;

  return {
    origin: `http://127.0.0.1:${port}`,
    async [Symbol.asyncDispose]() {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    }
  };
}
