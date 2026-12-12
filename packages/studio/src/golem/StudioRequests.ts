// Import Third-party Dependencies
import type { ProfileCaptureRequest } from "@jolly-pixel/editor.host";
import {
  STUDIO_REQUEST_ROOM,
  studioCaptureTimeoutMs,
  type StudioRequestBody
} from "@jolly-pixel/server";
import {
  StudioRequestResponder,
  type StudioRequestRoom,
  type StudioRequestRoomSource
} from "@jolly-pixel/server/client";

// Import Internal Dependencies
import type { PlayStats } from "../play/PlayStats.ts";
import type { EditorTabs } from "../tabs/EditorTabs.ts";

export interface ProfiledAssets {
  readonly tabs: Pick<EditorTabs, "ids">;
  captureProfile(assetId: string, request: ProfileCaptureRequest): Promise<unknown>;
}

export interface ProfiledPlay {
  readonly stats: Pick<PlayStats, "active" | "subscribeActive">;
  capture(request: ProfileCaptureRequest): Promise<unknown>;
}

export class StudioRequests implements Disposable {
  static join(
    rooms: StudioRequestRoomSource,
    assets: ProfiledAssets,
    play: ProfiledPlay | null
  ): StudioRequests {
    return new StudioRequests(rooms.room(STUDIO_REQUEST_ROOM), assets, play);
  }

  readonly #responder: StudioRequestResponder;
  readonly #assets: ProfiledAssets;
  readonly #play: ProfiledPlay | null;
  readonly #stopPlay: (() => void) | null;

  constructor(
    room: StudioRequestRoom,
    assets: ProfiledAssets,
    play: ProfiledPlay | null
  ) {
    this.#responder = new StudioRequestResponder(room, (body) => this.#answer(body));
    this.#assets = assets;
    this.#play = play;
    this.#stopPlay = play?.stats.subscribeActive(() => this.publish()) ?? null;
    this.publish();
  }

  publish(): void {
    this.#responder.publishTargets({
      assetIds: this.#assets.tabs.ids(),
      play: this.#play?.stats.active ?? false
    });
  }

  dispose(): void {
    this.#stopPlay?.();
    this.#responder.dispose();
  }

  [Symbol.dispose](): void {
    this.dispose();
  }

  async #answer(
    body: StudioRequestBody
  ): Promise<unknown> {
    switch (body.action) {
      case "capture": {
        const request: ProfileCaptureRequest = {
          frames: body.frames,
          timeoutMs: studioCaptureTimeoutMs(body.frames)
        };
        if (body.target.kind === "asset") {
          return this.#assets.captureProfile(body.target.assetId, request);
        }
        if (this.#play === null) {
          throw new Error("This studio cannot play.");
        }

        return this.#play.capture(request);
      }
      default:
        return body.action satisfies never;
    }
  }
}
