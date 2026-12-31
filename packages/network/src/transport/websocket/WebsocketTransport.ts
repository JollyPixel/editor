// Import Node.js Dependencies
import type {
  IncomingMessage,
  Server as HttpServer
} from "node:http";
import type { Http2SecureServer } from "node:http2";
import type { Duplex } from "node:stream";
import { randomUUID } from "node:crypto";

// Import Third-party Dependencies
import {
  WebSocketServer,
  type RawData,
  type WebSocket
} from "ws";

// Import Internal Dependencies
import type { Server } from "../../server/Server.ts";
import type { Logger } from "../../server/logger.ts";
import type { PeerIdentity } from "../../server/auth/AuthenticationProvider.ts";
import type { ReceivedFrame } from "../../protocol/frame/Frame.ts";
import {
  UNAUTHORIZED_CLOSE_CODE,
  UNAUTHORIZED_CLOSE_REASON
} from "../../protocol/constants.ts";
import { WEBSOCKET_PROTOCOL } from "./constants.ts";
import { parseCredential } from "./credential.ts";
import { HandshakePolicy } from "./HandshakePolicy.ts";
import { WebsocketConnection } from "./WebsocketConnection.ts";
import { WriteBatch } from "./WriteBatch.ts";

// CONSTANTS
const kDefaultCompressionLevel = 3;
const kDefaultCompressionThreshold = 1024;
const kDefaultMaxPayload = 16 * 1024 * 1024;
const kRefusedMaxPayload = 64 * 1024;
const kDefaultMaxBufferedBytes = 32 * 1024 * 1024;
const kDefaultHeartbeatMs = 30_000;
const kForbiddenResponse = [
  "HTTP/1.1 403 Forbidden",
  "Connection: close",
  "Content-Length: 0",
  "",
  ""
].join("\r\n");

export interface WebsocketCompressionOptions {
  /**
   * zlib level, from 1 (fastest) to 9 (smallest).
   * @default 3
   */
  level?: number;
  /**
   * Messages shorter than this many bytes are sent uncompressed.
   * @default 1024
   */
  threshold?: number;
}

export interface RestrictedPayloadOptions {
  /**
   * Largest message of a restricted client, in bytes.
   */
  maxPayload: number;
  /**
   * Whether a client is restricted, asked once as it connects.
   */
  applies: (identity: PeerIdentity) => boolean;
}

export interface WebsocketTransportBaseOptions {
  /**
   * Server that authenticates upgrades and receives client connections,
   * messages and disconnects. Its logger is reused by the transport.
   */
  server: Server;
  /**
   * Negotiates permessage-deflate with clients that offer it.
   * `true` uses the default level and threshold.
   * @default false
   */
  compression?: boolean | WebsocketCompressionOptions;
  /**
   * Host header values accepted on upgrade, against DNS rebinding.
   * IP addresses, `localhost` and `*.localhost` are always accepted.
   * An entry starting with "." also accepts its subdomains.
   * `true` accepts any host.
   * @default []
   */
  allowedHosts?: readonly string[] | true;
  /**
   * Browser origins accepted on upgrade, besides the request's own host.
   * Upgrades without an Origin header, sent by non-browser clients, are
   * accepted. `true` accepts any origin.
   * @default []
   */
  allowedOrigins?: readonly string[] | true;
  /**
   * Largest client message, in bytes. A larger one closes the socket
   * with code 1009.
   * @default 16 MiB
   */
  maxPayload?: number;
  /**
   * A smaller `maxPayload` for some clients, such as read-only ones.
   * @default none
   */
  restricted?: RestrictedPayloadOptions;
  /**
   * Bytes a socket may have queued for sending. Past it, the client is
   * a slow reader and its socket is terminated.
   * @default 32 MiB
   */
  maxBufferedBytes?: number;
  /**
   * Milliseconds between pings. A socket that has not answered the
   * previous ping is terminated. 0 disables pings.
   * @default 30_000
   */
  heartbeatMs?: number;
}

export interface WebsocketListeningOptions extends WebsocketTransportBaseOptions {
  /**
   * WebSocket upgrade path, matched exactly against the request pathname.
   * Upgrades on other paths are left to other listeners, such as Vite HMR.
   */
  path: string;
  /**
   * HTTP server whose "upgrade" events are handled.
   * Closing it terminates every connected client.
   */
  httpServer: HttpServer | Http2SecureServer;
}

export interface WebsocketHandedOptions extends WebsocketTransportBaseOptions {
  path?: undefined;
  httpServer?: undefined;
}

export type WebsocketTransportOptions =
  | WebsocketListeningOptions
  | WebsocketHandedOptions;

export class WebsocketTransport implements Disposable {
  #server: Server;
  #logger: Logger;
  #sockets: WebSocketServer;
  #restrictedSockets: WebSocketServer;
  #refusedSockets: WebSocketServer;
  #restricts: (identity: PeerIdentity) => boolean;
  #policy: HandshakePolicy;
  #maxBufferedBytes: number;
  #compressionThreshold: number;
  #heartbeat: ReturnType<typeof setInterval> | null = null;
  #connections = new Set<WebsocketConnection>();
  #writes = new WriteBatch();
  #detach = (): void => undefined;

  constructor(
    options: WebsocketTransportOptions
  ) {
    const {
      server,
      compression = false,
      allowedHosts,
      allowedOrigins,
      maxPayload = kDefaultMaxPayload,
      restricted = {
        maxPayload,
        applies: () => false
      },
      maxBufferedBytes = kDefaultMaxBufferedBytes,
      heartbeatMs = kDefaultHeartbeatMs
    } = options;
    this.#server = server;
    this.#logger = server.logger;
    this.#policy = new HandshakePolicy({
      allowedHosts,
      allowedOrigins
    });
    this.#maxBufferedBytes = maxBufferedBytes;
    const {
      level = kDefaultCompressionLevel,
      threshold = kDefaultCompressionThreshold
    } = typeof compression === "boolean" ? {} : compression;
    this.#compressionThreshold = threshold;

    const perMessageDeflate = compression === false ?
      false :
      {
        threshold,
        zlibDeflateOptions: {
          level
        }
      };
    this.#restricts = restricted.applies;
    [
      this.#sockets,
      this.#restrictedSockets,
      this.#refusedSockets
    ] = [
      maxPayload,
      restricted.maxPayload,
      kRefusedMaxPayload
    ].map((limit) => {
      const sockets = new WebSocketServer({
        noServer: true,
        maxPayload: limit,
        perMessageDeflate,
        handleProtocols(protocols) {
          return protocols.has(WEBSOCKET_PROTOCOL)
            ? WEBSOCKET_PROTOCOL
            : false;
        }
      });
      sockets.on(
        "error",
        (error) => this.#logger.withError(error).error("server error")
      );

      return sockets;
    });

    if (heartbeatMs > 0) {
      this.#heartbeat = setInterval(
        () => this.#probe(),
        heartbeatMs
      );
      this.#heartbeat.unref();
    }

    if (options.httpServer !== undefined) {
      this.#detach = this.#listen(options.httpServer, options.path);
    }
  }

  handleUpgrade(
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer
  ): void {
    function destroySocket(): void {
      socket.destroy();
    }
    socket.on("error", destroySocket);

    const remoteAddress = req.socket.remoteAddress;
    const refusal = this.#policy.checkHandshake(req.headers);
    if (refusal !== null) {
      this.#logger
        .withMetadata({
          remoteAddress,
          host: req.headers.host,
          origin: req.headers.origin,
          reason: refusal
        })
        .warn("upgrade refused");
      socket.once("finish", destroySocket);
      socket.end(kForbiddenResponse);

      return;
    }

    const clientId = randomUUID();

    void this.#authenticate(req, clientId)
      .then((identity) => {
        socket.off("error", destroySocket);
        if (socket.destroyed) {
          return;
        }

        if (identity === null) {
          this.#refusedSockets.handleUpgrade(req, socket, head, (ws) => {
            ws.on(
              "error",
              (error) => this.#logger
                .withError(error)
                .debug("refused socket error")
            );
            ws.close(
              UNAUTHORIZED_CLOSE_CODE,
              UNAUTHORIZED_CLOSE_REASON
            );
          });

          return;
        }

        const sockets = this.#restricts(identity) ?
          this.#restrictedSockets :
          this.#sockets;
        sockets.handleUpgrade(req, socket, head, (ws) => {
          this.#onWebsocketClientConnect(
            ws,
            socket,
            clientId,
            identity
          );
        });
      });
  }

  async #authenticate(
    req: IncomingMessage,
    clientId: string
  ): Promise<PeerIdentity | null> {
    const remoteAddress = req.socket.remoteAddress;
    const credential = parseCredential(req.headers["sec-websocket-protocol"]);
    if (!credential.ok) {
      this.#logger
        .withMetadata({
          clientId,
          remoteAddress,
          outcome: "unauthorized",
          reason: credential.val
        })
        .warn("client rejected");

      return null;
    }

    return this.#server.authenticate({
      clientId,
      url: req.url ?? "",
      headers: req.headers,
      remoteAddress,
      credential: credential.val
    });
  }

  #listen(
    httpServer: HttpServer | Http2SecureServer,
    path: string
  ): () => void {
    const upgrade = (
      req: IncomingMessage,
      socket: Duplex,
      head: Buffer
    ): void => {
      const queryIndex = (req.url ?? "").indexOf("?");
      const requestPath = queryIndex === -1 ? req.url : req.url?.slice(0, queryIndex);
      if (requestPath === path) {
        this.handleUpgrade(req, socket, head);
      }
    };
    const close = (): void => this[Symbol.dispose]();
    httpServer.on("upgrade", upgrade);
    httpServer.once("close", close);
    this.#logger.info(`WebSocket transport listening on ${path}`);

    return () => {
      httpServer.off("upgrade", upgrade);
      httpServer.off("close", close);
    };
  }

  [Symbol.dispose](): void {
    this.#detach();
    if (this.#heartbeat !== null) {
      clearInterval(this.#heartbeat);
      this.#heartbeat = null;
    }
    this.#writes.flush();
    for (const sockets of [
      this.#sockets,
      this.#restrictedSockets,
      this.#refusedSockets
    ]) {
      for (const client of sockets.clients) {
        client.terminate();
      }
      sockets.close();
    }
  }

  #probe(): void {
    for (const connection of this.#connections) {
      connection.probe();
    }
  }

  #onWebsocketClientConnect(
    socket: WebSocket,
    stream: Duplex,
    clientId: string,
    identity: PeerIdentity
  ): void {
    const handle = new WebsocketConnection({
      id: clientId,
      socket,
      logger: this.#logger,
      maxBufferedBytes: this.#maxBufferedBytes,
      compressionThreshold: this.#compressionThreshold,
      onMessage: (frame) => serverConnection.receive(frame),
      holdWrites: () => this.#writes.hold(stream),
      encodeText: (text) => this.#writes.encode(text)
    });
    this.#connections.add(handle);
    const serverConnection = this.#server.connect(
      handle,
      identity
    );

    socket.on(
      "message",
      (raw, isBinary) => handle.receive(toFrame(raw, isBinary))
    );
    socket.on(
      "pong",
      () => handle.markAlive()
    );
    socket.on(
      "close",
      () => {
        this.#connections.delete(handle);
        void serverConnection.close();
      }
    );
    socket.on(
      "error",
      (error) => this.#logger
        .withError(error)
        .error("client socket error")
    );
  }
}

function toFrame(
  raw: RawData,
  isBinary: boolean
): ReceivedFrame {
  if (!isBinary) {
    return raw.toString();
  }
  if (Array.isArray(raw)) {
    return Buffer.concat(raw);
  }

  return raw;
}
