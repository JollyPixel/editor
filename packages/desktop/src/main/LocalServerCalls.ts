// Import Node.js Dependencies
import { EventEmitter } from "node:events";

// Import Internal Dependencies
import type { LocalServerStatus } from "../preload/api.ts";
import type {
  CallReply,
  ServerCall,
  ServerCallResult,
  ServerMessage
} from "../server/protocol.ts";
import type { LocalServer } from "./LocalServer.ts";

interface LocalServerCallsEvents {
  "projects-changed": [];
}

type PendingCall = PromiseWithResolvers<ServerCallResult<ServerCall>>;

export class LocalServerCalls
  extends EventEmitter<LocalServerCallsEvents> {
  #server: LocalServer;
  #pending = new Map<number, PendingCall>();
  #nextId = 0;

  constructor(
    server: LocalServer
  ) {
    super();
    this.#server = server;
    server.on("message", (message) => this.#receive(message));
    server.on("status", (status) => this.#follow(status));
  }

  async call<TCall extends ServerCall>(
    call: TCall
  ): Promise<ServerCallResult<TCall>> {
    const id = this.#nextId++;
    this.#server.post({
      type: "call",
      id,
      call
    });
    const pending: PendingCall = Promise.withResolvers();
    this.#pending.set(id, pending);

    return pending.promise as Promise<ServerCallResult<TCall>>;
  }

  #receive(
    message: ServerMessage
  ): void {
    switch (message.type) {
      case "reply":
        this.#settle(message);
        break;
      case "projects-changed":
        this.emit("projects-changed");
        break;
      default:
        message satisfies never;
    }
  }

  #settle(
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

  #follow(
    status: LocalServerStatus
  ): void {
    if (status.state !== "stopped" && status.state !== "failed") {
      return;
    }

    for (const pending of this.#pending.values()) {
      pending.reject(new Error("The local server stopped."));
    }
    this.#pending.clear();
  }
}
