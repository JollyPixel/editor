// Import Third-party Dependencies
import { UnknownAssetError } from "@jolly-pixel/asset-server";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { GameArchive } from "../export/GameArchive.ts";
import type { PlayerBundle } from "../export/PlayerBundle.ts";
import { BUILT_IN_PHYSICS_ONLY } from "../play/PhysicsModules.ts";
import {
  PlayableGame,
  type GameArtifact,
  type GameBackend
} from "../play/PlayableGame.ts";
import { PLAY_PAGE_PATHNAMES } from "../play/playPage.ts";
import { GAME_FAILURES } from "../routes/gameFailures.ts";
import {
  parseGameRequest,
  type GameRequest
} from "../routes/GameRequest.ts";
import {
  GAME_URL_PATH,
  type GameExportAssets
} from "../routes/gameRoutes.ts";
import type { ProjectGameSettings } from "../settings/GameSettings.ts";
import type { PlayResponse } from "./protocol.ts";

// CONSTANTS
const kNoStore = "no-store";
const kUnknownFailure = [Error, 500, "unknown"] as const;

export interface OfflineGameOptions {
  backend: GameBackend;
  settings: ProjectGameSettings;
  page: () => Promise<string>;
  player: () => Promise<PlayerBundle>;
}

export class OfflineGame {
  #options: OfflineGameOptions;
  #game: PlayableGame;

  constructor(
    options: OfflineGameOptions
  ) {
    this.#options = options;
    this.#game = new PlayableGame({
      backend: options.backend,
      settings: options.settings,
      physicsModules: BUILT_IN_PHYSICS_ONLY,
      opens: () => true
    });
  }

  async respond(
    url: URL
  ): Promise<PlayResponse> {
    try {
      const { type, cacheControl, bytes } = await this.#answer(url);

      return {
        status: 200,
        contentType: type,
        cacheControl,
        body: bytes
      };
    }
    catch (error) {
      const [, status, code] = GAME_FAILURES.find(
        ([type]) => error instanceof type
      ) ?? kUnknownFailure;

      return {
        status,
        contentType: "application/json",
        cacheControl: kNoStore,
        body: new TextEncoder().encode(JSON.stringify({
          code,
          message: errorMessage(error)
        }))
      };
    }
  }

  async #answer(
    url: URL
  ): Promise<GameArtifact> {
    const { pathname, searchParams } = url;
    if (PLAY_PAGE_PATHNAMES.has(pathname)) {
      return {
        type: "text/html; charset=utf-8",
        cacheControl: kNoStore,
        bytes: new TextEncoder().encode(
          this.#game.playPage(await this.#options.page())
        )
      };
    }

    const request = pathname.startsWith(GAME_URL_PATH) ?
      parseGameRequest(pathname.slice(GAME_URL_PATH.length), searchParams) :
      null;
    if (request === null) {
      throw new UnknownAssetError(pathname);
    }

    return this.#route(request);
  }

  async #route(
    request: GameRequest
  ): Promise<GameArtifact> {
    switch (request.route) {
      case "manifest":
        return {
          type: "application/json",
          cacheControl: kNoStore,
          bytes: new TextEncoder().encode(
            JSON.stringify(this.#game.manifest(request.query.start))
          )
        };
      case "artifact":
        return this.#game.artifact(
          request.params.assetId,
          request.params.revision
        );
      case "module":
        return this.#game.module(
          request.params["*"],
          request.query.revision
        );
      case "physics":
        return this.#game.physicsModule();
      case "export":
        return {
          type: "application/zip",
          cacheControl: kNoStore,
          bytes: await this.#export(request.query.assets)
        };
      default:
        return request satisfies never;
    }
  }

  async #export(
    assets: GameExportAssets
  ): Promise<Uint8Array> {
    const { backend, settings, player } = this.#options;
    const archive = new GameArchive({
      backend,
      settings,
      physicsModules: BUILT_IN_PHYSICS_ONLY
    });
    const chunks: Uint8Array[] = [];
    let length = 0;
    for await (const chunk of await archive.zip(player, assets)) {
      chunks.push(chunk);
      length += chunk.byteLength;
    }

    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return bytes;
  }
}
