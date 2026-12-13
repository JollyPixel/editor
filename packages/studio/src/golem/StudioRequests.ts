// Import Third-party Dependencies
import type { ProfileCaptureRequest } from "@jolly-pixel/editor.host";
import {
  STUDIO_REQUEST_ROOM,
  studioCaptureTimeoutMs,
  type StudioRequestBody,
  type StudioSnapshot,
  type StudioSnapshotView
} from "@jolly-pixel/server";
import {
  StudioRequestResponder,
  type StudioRequestRoom,
  type StudioRequestRoomSource
} from "@jolly-pixel/server/client";

// Import Internal Dependencies
import type { PlayStats } from "../play/PlayStats.ts";
import type { EditorTabs } from "../tabs/EditorTabs.ts";

export interface RequestedAssets {
  readonly tabs: Pick<EditorTabs, "ids">;
  captureProfile(assetId: string, request: ProfileCaptureRequest): Promise<unknown>;
  snapshot(
    assetId: string,
    views: readonly StudioSnapshotView[] | undefined,
    size: number
  ): Promise<StudioSnapshot>;
}

export interface ProfiledPlay {
  readonly stats: Pick<PlayStats, "active" | "subscribeActive">;
  capture(request: ProfileCaptureRequest): Promise<unknown>;
}

export class StudioRequests implements Disposable {
  static join(
    rooms: StudioRequestRoomSource,
    assets: RequestedAssets,
    play: ProfiledPlay | null
  ): StudioRequests {
    return new StudioRequests(rooms.room(STUDIO_REQUEST_ROOM), assets, play);
  }

  readonly #responder: StudioRequestResponder;
  readonly #assets: RequestedAssets;
  readonly #play: ProfiledPlay | null;
  readonly #stopPlay: (() => void) | null;

  constructor(
    room: StudioRequestRoom,
    assets: RequestedAssets,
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
      case "snapshot":
        return this.#assets.snapshot(body.target.assetId, body.views, body.size);
      default:
        return body satisfies never;
    }
  }
}
