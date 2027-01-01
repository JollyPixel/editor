// Import Third-party Dependencies
import type { Logger } from "@jolly-pixel/network";
import { PinoTransport } from "@loglayer/transport-pino";
import { LogLayer } from "loglayer";
import pino from "pino";

// Import Internal Dependencies
import {
  LogForwarding,
  type LogTransport
} from "./LogForwarding.ts";

// CONSTANTS
export const LOG_LEVELS = [
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
  "silent"
] as const;
export const DEFAULT_LOG_LEVEL = "info";
const kSecretKeys = [
  "password",
  "masterPassword",
  "secret",
  "token",
  "authorization",
  "cookie"
];
const kStdout = 1;

export type LogLevel = typeof LOG_LEVELS[number];

export interface ServerLogSettings {
  /**
   * @default DEFAULT_LOG_LEVEL
   */
  level?: LogLevel;
  /**
   * Receives every line besides stdout.
   */
  transport?: LogTransport;
}

export interface ServerLogOptions extends ServerLogSettings {
  /**
   * Folder the transport resolves from.
   * @default process.cwd()
   */
  base?: string;
}

export class ServerLog implements AsyncDisposable {
  readonly logger: Logger;

  #forwarding: LogForwarding | undefined;

  constructor(
    options: ServerLogOptions = {}
  ) {
    const {
      level = DEFAULT_LOG_LEVEL,
      transport,
      base = process.cwd()
    } = options;
    const stdout = pino.destination(kStdout);
    this.#forwarding = transport === undefined ?
      undefined :
      new LogForwarding({
        transport,
        base,
        onFailure: (error) => this.logger
          .withError(error)
          .error("log forwarding stopped")
      });
    const logLayer = new LogLayer({
      transport: new PinoTransport({
        logger: pino(
          {
            name: "server",
            level,
            redact: kSecretKeys.flatMap((key) => [key, `*.${key}`])
          },
          this.#forwarding === undefined ?
            stdout :
            pino.multistream([
              { level: "trace", stream: stdout },
              { level: "trace", stream: this.#forwarding }
            ])
        )
      })
    });
    this.logger = level === "silent" ?
      logLayer.disableLogging() :
      logLayer.setLevel(level);
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.#forwarding?.[Symbol.asyncDispose]();
  }
}
