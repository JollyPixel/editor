// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import { setImmediate } from "node:timers/promises";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { WebSocket } from "ws";

// Import Internal Dependencies
import {
  WebsocketConnection,
  type WebsocketConnectionSocket,
  type WebsocketSendOptions
} from "#src/transport/websocket/WebsocketConnection.ts";
import type { ReceivedFrame } from "#src/protocol/frame/Frame.ts";
import { captureLogger } from "../../helpers/captureLogger.ts";

// CONSTANTS
const kCompressionThreshold = 8;

class FakeSocket implements WebsocketConnectionSocket {
  readyState: number = WebSocket.OPEN;
  bufferedAmount = 0;
  isPaused = false;
  terminated = false;
  sent: Uint8Array[] = [];
  options: WebsocketSendOptions[] = [];

  send(
    data: Uint8Array<ArrayBuffer>,
    options: WebsocketSendOptions
  ): void {
    this.sent.push(data);
    this.options.push(options);
  }

  ping = () => void 0;

  pause(): void {
    this.isPaused = true;
  }

  resume(): void {
    this.isPaused = false;
  }

  terminate(): void {
    this.terminated = true;
  }

  close = () => void 0;
}

function connectionOver(
  socket: FakeSocket,
  onMessage: (frame: ReceivedFrame) => void | Promise<void> = () => Promise.resolve()
): WebsocketConnection {
  return new WebsocketConnection({
    id: "client-1",
    socket,
    logger: captureLogger().logger,
    maxBufferedBytes: 1024,
    compressionThreshold: kCompressionThreshold,
    onMessage,
    holdWrites: () => void 0,
    encodeText: (text) => Buffer.from(text)
  });
}

describe("WebsocketConnection", () => {
  test("terminates a slow reader whose send queue is past maxBufferedBytes", () => {
    const socket = new FakeSocket();
    const connection = connectionOver(socket);

    socket.bufferedAmount = 1024;
    connection.sendFrame("\"kept\"");
    socket.bufferedAmount = 1025;
    connection.sendFrame("\"dropped\"");

    assert.deepEqual(socket.sent, [Buffer.from("\"kept\"")]);
    assert.strictEqual(socket.terminated, true);
  });

  test("deflates text from the threshold up but a binary frame only when the sender asks", () => {
    const socket = new FakeSocket();
    const connection = connectionOver(socket);
    const bytes = new Uint8Array(kCompressionThreshold);

    connection.sendFrame("\"texts\" ");
    connection.sendFrame(bytes);
    connection.sendFrame(bytes, { compress: true });
    connection.sendFrame("\"texts\" ", { compress: false });

    assert.deepEqual(socket.options, [
      { binary: false, compress: true },
      { binary: true, compress: false },
      { binary: true, compress: true },
      { binary: false, compress: true }
    ]);
  });

  test("sends a message shorter than the threshold uncompressed", () => {
    const socket = new FakeSocket();
    const connection = connectionOver(socket);

    connection.sendFrame("\"text\"");
    connection.sendFrame(new Uint8Array(kCompressionThreshold - 1), { compress: true });

    assert.deepEqual(socket.options, [
      { binary: false, compress: false },
      { binary: true, compress: false }
    ]);
  });

  test("measures text against the threshold in UTF-8 bytes", () => {
    const socket = new FakeSocket();
    const connection = connectionOver(socket);

    connection.sendFrame("\"éèà\"");

    assert.deepEqual(socket.options, [{ binary: false, compress: true }]);
  });

  test("keeps reading when every message is handled before the next arrives", () => {
    const socket = new FakeSocket();
    const connection = connectionOver(socket, () => undefined);

    for (let index = 0; index < 128; index++) {
      connection.receive("{}");
    }

    assert.strictEqual(socket.isPaused, false);
  });

  test("pauses reading at 64 messages in flight and resumes once 16 remain", async() => {
    const socket = new FakeSocket();
    const handlers: PromiseWithResolvers<void>[] = [];
    const connection = connectionOver(socket, () => {
      const handler = Promise.withResolvers<void>();
      handlers.push(handler);

      return handler.promise;
    });

    for (let index = 0; index < 63; index++) {
      connection.receive("{}");
    }
    assert.strictEqual(socket.isPaused, false);
    connection.receive("{}");
    assert.strictEqual(socket.isPaused, true);

    for (const handler of handlers.splice(0, 47)) {
      handler.resolve();
    }
    await setImmediate();
    assert.strictEqual(socket.isPaused, true);

    handlers.shift()?.resolve();
    await setImmediate();
    assert.strictEqual(socket.isPaused, false);
  });
});
