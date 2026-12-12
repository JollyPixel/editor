// Import Internal Dependencies
import {
  STUDIO_REQUEST_ASKED,
  STUDIO_REQUEST_ERROR_MAX_LENGTH,
  STUDIO_REQUEST_REPLY,
  STUDIO_REQUEST_ROOM,
  STUDIO_REQUEST_TARGETS,
  type StudioRequestBody,
  type StudioRequestMessage,
  type StudioTargets
} from "./studioRequest.ts";
import type {
  StudioRequestRoom,
  StudioRequestRoomSource
} from "./StudioRequestClient.ts";

export type StudioRequestHandler = (
  body: StudioRequestBody
) => Promise<unknown>;

export class StudioRequestResponder implements Disposable {
  static join(
    rooms: StudioRequestRoomSource,
    handler: StudioRequestHandler
  ): StudioRequestResponder {
    return new StudioRequestResponder(rooms.room(STUDIO_REQUEST_ROOM), handler);
  }

  readonly room: StudioRequestRoom;

  readonly #handler: StudioRequestHandler;
  #targets: StudioTargets | null = null;

  constructor(
    room: StudioRequestRoom,
    handler: StudioRequestHandler
  ) {
    this.room = room;
    this.#handler = handler;
    room.on("message", this.#onMessage);
    room.on("sync", this.#sendTargets);
    room.join();
  }

  publishTargets(
    targets: StudioTargets
  ): void {
    this.#targets = {
      assetIds: [...targets.assetIds],
      play: targets.play
    };
    this.#sendTargets();
  }

  dispose(): void {
    this.room.off("message", this.#onMessage);
    this.room.off("sync", this.#sendTargets);
    this.room.leave();
  }

  [Symbol.dispose](): void {
    this.dispose();
  }

  async #answer(
    requestId: string,
    body: StudioRequestBody
  ): Promise<void> {
    let error: string | null = null;
    let result: unknown = null;
    try {
      result = await this.#handler(body);
    }
    catch (cause) {
      error = (cause instanceof Error ? cause.message : String(cause))
        .slice(0, STUDIO_REQUEST_ERROR_MAX_LENGTH);
    }

    this.room.send({
      type: STUDIO_REQUEST_REPLY,
      requestId,
      error,
      result
    });
  }

  readonly #sendTargets = (): void => {
    if (this.#targets !== null) {
      this.room.send({
        type: STUDIO_REQUEST_TARGETS,
        assetIds: [...this.#targets.assetIds],
        play: this.#targets.play
      });
    }
  };

  readonly #onMessage = (
    message: StudioRequestMessage
  ): void => {
    if (message.type === STUDIO_REQUEST_ASKED) {
      void this.#answer(message.requestId, message.body);
    }
  };
}
