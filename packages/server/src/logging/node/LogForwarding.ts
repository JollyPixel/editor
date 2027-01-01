// Import Node.js Dependencies
import { createRequire } from "node:module";
import path from "node:path";

// Import Third-party Dependencies
import { withTimeout } from "@jolly-pixel/utils";
import pino from "pino";

// CONSTANTS
const kBuiltInTarget = "pino/file";
const kCloseTimeoutMs = 15_000;

export interface LogTransport {
  /**
   * Package, or path of a module, exporting a pino transport. A relative path
   * starts with a dot.
   */
  target: string;
  /**
   * Given to the transport, and structured-cloned to its worker thread.
   * @default {}
   */
  options?: Record<string, unknown>;
}

export interface LogForwardingOptions {
  transport: LogTransport;
  /**
   * Folder the target resolves from.
   */
  base: string;
  /**
   * Told once why the transport stopped.
   */
  onFailure: (error: Error) => void;
}

export class LogForwarding implements AsyncDisposable {
  #stream: ReturnType<typeof pino.transport>;
  #closed: Promise<void>;
  #open = true;
  #failed = false;

  constructor(
    options: LogForwardingOptions
  ) {
    const { transport, base, onFailure } = options;
    this.#stream = pino.transport({
      target: resolveTarget(transport.target, base),
      options: transport.options ?? {}
    });
    this.#closed = new Promise((resolve) => {
      this.#stream.once("close", () => resolve());
    });
    this.#stream.on("error", (error: Error) => {
      this.#open = false;
      if (!this.#failed) {
        this.#failed = true;
        onFailure(error);
      }
    });
  }

  write(
    line: string
  ): void {
    if (this.#open) {
      this.#stream.write(line);
    }
  }

  async [Symbol.asyncDispose](): Promise<void> {
    if (this.#open) {
      this.#open = false;
      this.#stream.end();
      await withTimeout(
        this.#closed,
        kCloseTimeoutMs,
        "the log transport did not close"
      );
    }
  }
}

function resolveTarget(
  target: string,
  base: string
): string {
  if (target === kBuiltInTarget) {
    return target;
  }
  try {
    return createRequire(path.join(path.resolve(base), "package.json"))
      .resolve(target);
  }
  catch (error) {
    throw new Error(
      `the log transport "${target}" was not found from "${base}"`,
      { cause: error }
    );
  }
}
