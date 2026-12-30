// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import type { Room } from "@jolly-pixel/network/client";
import type { ScriptOutline } from "@jolly-pixel/scripting";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  outlineMessageSchema,
  SCRIPT_OUTLINE_REQUESTED,
  type ScriptOutlineRequest
} from "./ScriptCommand.schema.ts";

export type ScriptOutlineFeedEvents = {
  change: (outline: ScriptOutline) => void;
};

export class ScriptOutlineFeed extends Emitter<ScriptOutlineFeedEvents> {
  #room: Room;
  #outline: ScriptOutline | null = null;
  #serialized = "";
  #answered = Promise.withResolvers<void>();

  #onMessage = (
    message: unknown
  ): void => {
    const parsed = z.safeParse(outlineMessageSchema, message);
    if (!parsed.success) {
      return;
    }

    const { outline } = parsed.data;
    this.#answered.resolve();
    if (outline === null) {
      return;
    }

    const serialized = JSON.stringify(outline);
    if (serialized !== this.#serialized) {
      this.#outline = outline;
      this.#serialized = serialized;
      this.emit("change", outline);
    }
  };

  constructor(
    room: Room
  ) {
    super();
    this.#room = room;
    this.#room.on("message", this.#onMessage);
  }

  get outline(): ScriptOutline | null {
    return this.#outline;
  }

  get answered(): Promise<void> {
    return this.#answered.promise;
  }

  request(): void {
    this.#room.send({
      action: SCRIPT_OUTLINE_REQUESTED
    } satisfies ScriptOutlineRequest);
  }

  dispose(): void {
    this.#room.off("message", this.#onMessage);
  }
}
