// Import Third-party Dependencies
import { JOIN_EVENT } from "@jolly-pixel/network";
import type {
  Room,
  RoomRejectionEvent
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  STUDIO_REQUEST_ASK,
  STUDIO_REQUEST_REPLIED,
  STUDIO_REQUEST_ROOM,
  type StudioRequestBody,
  type StudioRequestCommand,
  type StudioRequestMessage
} from "./studioRequest.ts";
import { StudioRequestFailedError } from "./errors/StudioRequestFailedError.ts";

export type StudioRequestRoom = Room<StudioRequestCommand, StudioRequestMessage>;

export interface StudioRequestRoomSource {
  room(
    name: string
  ): StudioRequestRoom;
}

export interface StudioAskOptions {
  signal?: AbortSignal;
}

interface PendingAsk {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
}

export class StudioRequestClient implements Disposable {
  static join(
    rooms: StudioRequestRoomSource
  ): StudioRequestClient {
    return new StudioRequestClient(rooms.room(STUDIO_REQUEST_ROOM));
  }

  readonly #room: StudioRequestRoom;
  #pending = new Map<string, PendingAsk>();
  #nextId = 1;

  constructor(
    room: StudioRequestRoom
  ) {
    this.#room = room;
    room.on("message", this.#onMessage);
    room.on("denied", this.#onRefused);
    room.on("error", this.#onRefused);
    room.join();
  }

  async ask(
    body: StudioRequestBody,
    options: StudioAskOptions = {}
  ): Promise<unknown> {
    const { signal } = options;
    signal?.throwIfAborted();
    const requestId = String(this.#nextId++);
    const pending = Promise.withResolvers<unknown>();
    this.#pending.set(requestId, pending);
    function onAbort(): void {
      pending.reject(signal?.reason);
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    this.#room.send({
      type: STUDIO_REQUEST_ASK,
      requestId,
      body
    });

    try {
      return await pending.promise;
    }
    finally {
      this.#pending.delete(requestId);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  dispose(): void {
    this.#room.off("message", this.#onMessage);
    this.#room.off("denied", this.#onRefused);
    this.#room.off("error", this.#onRefused);
    this.#room.leave();
    this.#rejectAll(new StudioRequestFailedError("The connection to the studio was closed."));
  }

  [Symbol.dispose](): void {
    this.dispose();
  }

  #rejectAll(
    error: Error
  ): void {
    for (const pending of this.#pending.values()) {
      pending.reject(error);
    }
    this.#pending.clear();
  }

  readonly #onMessage = (
    message: StudioRequestMessage
  ): void => {
    if (message.type !== STUDIO_REQUEST_REPLIED) {
      return;
    }

    const pending = this.#pending.get(message.requestId);
    if (message.error === null) {
      pending?.resolve(message.result);
    }
    else {
      pending?.reject(new StudioRequestFailedError(message.error));
    }
  };

  readonly #onRefused = (
    event: RoomRejectionEvent
  ): void => {
    if (event.event === JOIN_EVENT) {
      this.#rejectAll(new StudioRequestFailedError(`The studio refused the request room: ${event.reason}`));
    }
  };
}
