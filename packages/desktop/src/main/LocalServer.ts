// Import Node.js Dependencies
import { EventEmitter } from "node:events";

// Import Third-party Dependencies
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { LocalServerStatus } from "../preload/api.ts";
import type {
  CallCommand,
  ServerCommand,
  ServerMessage,
  ServerReport,
  StartReport
} from "../server/protocol.ts";

// CONSTANTS
const kStopTimeoutMs = 5_000;

export interface ServerProcess {
  post(command: ServerCommand): void;
  onReport(listener: (report: ServerReport) => void): void;
  onExit(listener: (code: number) => void): void;
  kill(): void;
}

export interface LocalServerOptions {
  spawn: () => ServerProcess;
  signIn: (url: URL, sessionCookie: string) => Promise<void>;
  stopTimeoutMs?: number;
}

interface LocalServerEvents {
  status: [LocalServerStatus];
  message: [ServerMessage];
}

interface RunningProcess {
  child: ServerProcess;
  exited: Promise<void>;
}

export class LocalServer extends EventEmitter<LocalServerEvents> {
  #options: LocalServerOptions;
  #status: LocalServerStatus = {
    state: "stopped"
  };
  #running: RunningProcess | null = null;

  constructor(
    options: LocalServerOptions
  ) {
    super();
    this.#options = options;
  }

  get status(): LocalServerStatus {
    return this.#status;
  }

  start(): void {
    if (this.#running !== null) {
      return;
    }

    this.#update({
      state: "starting"
    });
    const child = this.#options.spawn();
    const { promise: exited, resolve } = Promise.withResolvers<void>();
    this.#running = {
      child,
      exited
    };
    child.onReport((report) => this.#onReport(child, report));
    child.onExit((code) => {
      this.#onExit(code);
      resolve();
    });
  }

  async stop(): Promise<void> {
    const running = this.#running;
    if (running === null) {
      return;
    }

    if (this.#status.state !== "stopping") {
      this.#update({
        state: "stopping"
      });
      running.child.post({
        type: "stop"
      });
    }
    const timer = setTimeout(
      () => running.child.kill(),
      this.#options.stopTimeoutMs ?? kStopTimeoutMs
    );
    await running.exited;
    clearTimeout(timer);
  }

  post(
    command: CallCommand
  ): void {
    if (this.#running === null || this.#status.state !== "running") {
      throw new Error("The local server is not running.");
    }

    this.#running.child.post(command);
  }

  async claim(
    sessionCookie: string
  ): Promise<void> {
    const status = this.#status;
    if (status.state !== "running") {
      throw new Error("The local server is not running.");
    }

    await this.#own(
      status.url,
      sessionCookie,
      () => this.#status === status
    );
  }

  #onReport(
    child: ServerProcess,
    report: ServerReport
  ): void {
    if (report.type === "ready" || report.type === "failed") {
      this.#settleStart(child, report);
    }
    else {
      this.emit("message", report);
    }
  }

  #settleStart(
    child: ServerProcess,
    report: StartReport
  ): void {
    if (this.#status.state !== "starting") {
      return;
    }

    if (report.type === "failed") {
      this.#fail(report.message);
    }
    else if (report.sessionCookie === null) {
      this.#update({
        state: "running",
        url: report.url,
        owner: false
      });
    }
    else {
      void this.#own(
        report.url,
        report.sessionCookie,
        () => this.#status.state === "starting" &&
          this.#running?.child === child
      );
    }
  }

  async #own(
    url: string,
    sessionCookie: string,
    current: () => boolean
  ): Promise<void> {
    try {
      await this.#options.signIn(new URL(url), sessionCookie);
    }
    catch (error) {
      if (current()) {
        this.#fail(
          `The app could not sign in to the local server. ${errorMessage(error)}`
        );
      }

      return;
    }
    if (current()) {
      this.#update({
        state: "running",
        url,
        owner: true
      });
    }
  }

  #fail(
    message: string
  ): void {
    this.#update({
      state: "failed",
      message
    });
    this.#running?.child.kill();
  }

  #onExit(
    code: number
  ): void {
    this.#running = null;
    if (this.#status.state === "stopping") {
      this.#update({
        state: "stopped"
      });
    }
    else if (this.#status.state !== "failed") {
      this.#update({
        state: "failed",
        message: `The local server exited with code ${code}.`
      });
    }
  }

  #update(
    status: LocalServerStatus
  ): void {
    this.#status = status;
    this.emit("status", status);
  }
}
