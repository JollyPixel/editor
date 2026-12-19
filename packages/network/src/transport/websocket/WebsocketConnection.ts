// Import Third-party Dependencies
import { WebSocket } from "ws";

// Import Internal Dependencies
import type { Logger } from "../../server/logger.ts";
import type { ClientConnection } from "../../server/connection/ClientConnection.ts";
import type { SendOptions } from "../../server/extension/ClientHandle.ts";
import type {
  Frame,
  ReceivedFrame
} from "../../protocol/frame/Frame.ts";

// CONSTANTS
const kPauseAtPendingMessages = 64;
const kResumeAtPendingMessages = 16;

export interface WebsocketSendOptions {
  binary: boolean;
  compress: boolean;
}

export interface WebsocketConnectionSocket {
  readonly readyState: number;
  readonly bufferedAmount: number;
  readonly isPaused: boolean;

  send(
    data: Uint8Array<ArrayBuffer>,
    options: WebsocketSendOptions
  ): void;
  ping(): void;
  pause(): void;
  resume(): void;
  terminate(): void;
  close(
    code: number,
    reason: string
  ): void;
}

export interface WebsocketConnectionOptions {
  id: string;
  socket: WebsocketConnectionSocket;
  logger: Logger;
  maxBufferedBytes: number;
  compressionThreshold: number;
  onMessage: (frame: ReceivedFrame) => Promise<void>;
  holdWrites: () => void;
  encodeText: (text: string) => Uint8Array<ArrayBuffer>;
}

export class WebsocketConnection implements ClientConnection {
  readonly id: string;

  #socket: WebsocketConnectionSocket;
  #logger: Logger;
  #maxBufferedBytes: number;
  #compressionThreshold: number;
  #onMessage: (frame: ReceivedFrame) => Promise<void>;
  #holdWrites: () => void;
  #encodeText: (text: string) => Uint8Array<ArrayBuffer>;
  #pending = 0;
  #awaitingPong = false;

  constructor(
    options: WebsocketConnectionOptions
  ) {
    this.id = options.id;
    this.#socket = options.socket;
    this.#logger = options.logger;
    this.#maxBufferedBytes = options.maxBufferedBytes;
    this.#compressionThreshold = options.compressionThreshold;
    this.#onMessage = options.onMessage;
    this.#holdWrites = options.holdWrites;
    this.#encodeText = options.encodeText;
  }

  sendFrame(
    frame: Frame,
    options: SendOptions = {}
  ): void {
    if (this.#socket.readyState !== WebSocket.OPEN) {
      return;
    }
    if (this.#socket.bufferedAmount > this.#maxBufferedBytes) {
      this.#logger
        .withMetadata({
          clientId: this.id,
          bufferedAmount: this.#socket.bufferedAmount
        })
        .warn("slow client terminated");
      this.#socket.terminate();

      return;
    }

    this.#holdWrites();
    const binary = typeof frame !== "string";
    const bytes = binary ? frame : this.#encodeText(frame);
    const compressible = !binary || options.compress === true;
    this.#socket.send(bytes, {
      binary,
      compress: compressible && bytes.byteLength >= this.#compressionThreshold
    });
  }

  receive(
    frame: ReceivedFrame
  ): void {
    this.#pending++;
    if (this.#pending >= kPauseAtPendingMessages) {
      this.#socket.pause();
    }

    void this.#onMessage(frame).then(this.#settle, this.#settle);
  }

  #settle = (): void => {
    this.#pending--;
    if (
      this.#pending <= kResumeAtPendingMessages &&
      this.#socket.isPaused
    ) {
      this.#socket.resume();
    }
  };

  probe(): void {
    if (this.#awaitingPong) {
      this.#logger
        .withMetadata({
          clientId: this.id,
          outcome: "terminated"
        })
        .debug("client missed a heartbeat");
      this.#socket.terminate();

      return;
    }

    this.#awaitingPong = true;
    this.#socket.ping();
  }

  markAlive(): void {
    this.#awaitingPong = false;
  }

  close(
    code: number,
    reason: string
  ): void {
    this.#socket.close(code, reason);
  }
}
