// Import Internal Dependencies
import type {
  ClientSocket,
  ClientSocketEvent
} from "../ClientSocket.ts";
import { GOING_AWAY_CLOSE_CODE } from "../constants.ts";
import { ChannelSocket } from "./ChannelSocket.ts";
import type {
  ChannelPort,
  ChannelSocketPortFactory
} from "./ChannelPort.ts";
import {
  CHANNEL_TRANSPORT_TAG,
  addressedType,
  parseChannelMessage,
  type ChannelMessage
} from "./ChannelMessage.ts";

export interface ChannelTransportOptions {
  /**
   * Port shared with the `ChannelTransportHost`, started when it has `start()`.
   */
  port: ChannelPort;
  /**
   * Id of the `ChannelTransportHost` that serves the connections.
   * Messages from other hosts on the same port are ignored.
   */
  host: string;
  /**
   * Opens a dedicated port for each socket. Only the connect message then
   * travels on `port`. A host without a factory opening the same channels
   * closes the socket.
   */
  socketPort?: ChannelSocketPortFactory;
  /**
   * Opaque credential sent with each connection and handed to the host's
   * `open()`.
   */
  credential?: string;
}

interface SocketRecord {
  readonly socket: ChannelSocket;
  readonly port: ChannelPort | null;
}

export class ChannelTransport {
  readonly #port: ChannelPort;
  readonly #host: string;
  readonly #socketPort: ChannelSocketPortFactory | undefined;
  readonly #credential: string | undefined;
  readonly #sockets = new Map<string, SocketRecord>();
  #closed = false;

  readonly #onMessage = (event: { data: unknown; }): void => {
    if (addressedType(event.data, this.#host) !== "event") {
      return;
    }

    const message = parseChannelMessage(event.data);
    if (message?.type === "event") {
      this.#sockets.get(
        message.socket
      )?.socket.receive(message.event, message.data);
    }
  };

  constructor(
    options: ChannelTransportOptions
  ) {
    this.#port = options.port;
    this.#host = options.host;
    this.#socketPort = options.socketPort;
    this.#credential = options.credential;
    this.#listen(this.#port);
  }

  connect(): ClientSocket {
    if (this.#closed) {
      throw new Error("The channel transport is closed.");
    }

    const id = crypto.randomUUID();
    const port = this.#socketPort?.(id) ?? null;
    if (port !== null) {
      this.#listen(port);
    }
    const socket = new ChannelSocket({
      id,
      port: port ?? this.#port,
      host: this.#host,
      onClose: (closed) => this.#release(closed)
    });
    this.#sockets.set(id, {
      socket,
      port
    });
    this.#port.postMessage({
      tag: CHANNEL_TRANSPORT_TAG,
      host: this.#host,
      socket: id,
      type: "connect",
      dedicated: port !== null,
      credential: this.#credential
    } satisfies ChannelMessage);

    return socket;
  }

  close(
    event: ClientSocketEvent = {
      code: GOING_AWAY_CLOSE_CODE,
      reason: "Channel transport closed."
    }
  ): void {
    if (this.#closed) {
      return;
    }

    this.#closed = true;
    for (const { socket } of [...this.#sockets.values()]) {
      socket.terminate(event);
    }
    this.#port.removeEventListener(
      "message",
      this.#onMessage
    );
  }

  #listen(
    port: ChannelPort
  ): void {
    port.addEventListener(
      "message",
      this.#onMessage
    );
    port.start?.();
  }

  #release(
    id: string
  ): void {
    const port = this.#sockets.get(id)?.port ?? null;
    this.#sockets.delete(id);
    if (port !== null) {
      port.removeEventListener(
        "message",
        this.#onMessage
      );
      port.close?.();
    }
  }
}
