// Import Node.js Dependencies
import { EventEmitter } from "node:events";

// Import Third-party Dependencies
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { LocalServerStatus } from "../../ipc/pages.ts";
import type {
  CallReply,
  ServerCall,
  ServerCallResult,
  ServerCommand,
  ServerReport,
  StartReport
} from "../../ipc/server.ts";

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
  "projects-changed": [];
}

interface RunningProcess {
  child: ServerProcess;
  exited: Promise<void>;
}

type PendingCall = PromiseWithResolvers<ServerCallResult<ServerCall>>;

export class LocalServer extends EventEmitter<LocalServerEvents> {
  #options: LocalServerOptions;
  #status: LocalServerStatus = {
    state: "stopped"
  };
  #running: RunningProcess | null = null;
  #pending = new Map<number, PendingCall>();
  #nextCallId = 0;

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
    const running = {
      child,
      exited
    };
    this.#running = running;
    child.onReport((report) => this.#onReport(running, report));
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

  signedInUrl(): URL {
    const status = this.#status;
    if (status.state !== "running") {
      throw new Error("The local server is not running.");
    }
    if (!status.owner) {
      throw new Error("Create the owner of the local server first.");
    }

    return new URL(status.url);
  }

  async call<TCall extends ServerCall>(
    call: TCall
  ): Promise<ServerCallResult<TCall>> {
    if (this.#running === null || this.#status.state !== "running") {
      throw new Error("The local server is not running.");
    }

    const id = this.#nextCallId++;
    const pending: PendingCall = Promise.withResolvers();
    this.#pending.set(id, pending);
    this.#running.child.post({
      type: "call",
      id,
      call
    });

    return pending.promise as Promise<ServerCallResult<TCall>>;
  }

  async createOwner(
    username: string,
    password: string
  ): Promise<void> {
    const sessionCookie = await this.call({
      name: "create-owner",
      username,
      password
    });
    const running = this.#running;
    const status = this.#status;
    if (running === null || status.state !== "running") {
      throw new Error("The local server is not running.");
    }

    await this.#signIn(running, status.url, sessionCookie);
  }

  #onReport(
    running: RunningProcess,
    report: ServerReport
  ): void {
    switch (report.type) {
      case "ready":
      case "failed":
        this.#settleStart(running, report);
        break;
      case "reply":
        this.#settleCall(report);
        break;
      case "projects-changed":
        this.emit("projects-changed");
        break;
      default:
        report satisfies never;
    }
  }

  #settleStart(
    running: RunningProcess,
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
      void this.#signIn(running, report.url, report.sessionCookie);
    }
  }

  #settleCall(
    reply: CallReply
  ): void {
    const pending = this.#pending.get(reply.id);
    if (pending === undefined) {
      return;
    }

    this.#pending.delete(reply.id);
    if (reply.ok) {
      pending.resolve(reply.value);
    }
    else {
      pending.reject(new Error(reply.message));
    }
  }

  async #signIn(
    running: RunningProcess,
    url: string,
    sessionCookie: string
  ): Promise<void> {
    try {
      await this.#options.signIn(new URL(url), sessionCookie);
    }
    catch (error) {
      if (this.#serves(running)) {
        this.#fail(
          `The app could not sign in to the local server. ${errorMessage(error)}`
        );
      }

      return;
    }
    if (this.#serves(running)) {
      this.#update({
        state: "running",
        url,
        owner: true
      });
    }
  }

  #serves(
    running: RunningProcess
  ): boolean {
    const { state } = this.#status;

    return this.#running === running &&
      (state === "starting" || state === "running");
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
    for (const pending of this.#pending.values()) {
      pending.reject(new Error("The local server stopped."));
    }
    this.#pending.clear();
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

export function statusNote(
  status: LocalServerStatus
): string {
  switch (status.state) {
    case "stopped":
      return "The local server stopped.";
    case "starting":
      return "Starting the local server.";
    case "running":
      return `The local server listens on ${status.url}`;
    case "stopping":
      return "Stopping the local server.";
    case "failed":
      return `The local server failed. ${status.message}`;
    default:
      return status satisfies never;
  }
}
