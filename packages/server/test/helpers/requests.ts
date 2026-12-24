// Import Node.js Dependencies
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import http from "node:http";

// Import Third-party Dependencies
import { WEBSOCKET_PROTOCOL } from "@jolly-pixel/network";

// Import Internal Dependencies
import type { ApiFailureCode } from "#src/http/api.ts";
import type { Browser } from "#src/testing.ts";

export interface RawRequest {
  method: string;
  headers?: Record<string, string>;
  body: string | Uint8Array;
}

export function requestStatus(
  url: URL,
  options: RawRequest
): Promise<number | undefined> {
  const { promise, resolve, reject } = Promise.withResolvers<number | undefined>();
  const request = http.request(url, {
    method: options.method,
    headers: options.headers
  }, (response) => {
    response.resume();
    resolve(response.statusCode);
  });
  request.on("error", reject);
  request.end(options.body);

  return promise;
}

export function requestUpgrade(
  url: URL,
  headers: Record<string, string> = {}
): Promise<http.IncomingMessage> {
  const { promise, resolve, reject } = Promise.withResolvers<http.IncomingMessage>();
  const request = http.request(url, {
    headers: {
      connection: "Upgrade",
      upgrade: "websocket",
      "sec-websocket-version": "13",
      "sec-websocket-key": randomBytes(16).toString("base64"),
      "sec-websocket-protocol": WEBSOCKET_PROTOCOL,
      "sec-websocket-extensions": "permessage-deflate",
      ...headers
    }
  });
  request.once("upgrade", resolve);
  request.once("response", (response) => {
    response.resume();
    resolve(response);
  });
  request.once("error", reject);
  request.end();

  return promise;
}

export function sendJson(
  account: Pick<Browser, "fetch">,
  url: URL,
  body: unknown,
  init: RequestInit & { headers?: Record<string, string>; } = {}
): Promise<Response> {
  return account.fetch(url, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
    headers: {
      "content-type": "application/json",
      ...init.headers
    }
  });
}

export async function assertFailure(
  response: Response,
  status: number,
  code: ApiFailureCode,
  message = response.url
): Promise<void> {
  const failure = await response.json();

  assert.deepEqual([response.status, failure.code], [status, code], message);
}
