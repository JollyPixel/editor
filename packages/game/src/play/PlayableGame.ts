// Import Third-party Dependencies
import type { AssetRecord } from "@jolly-pixel/asset";
import {
  UnknownAssetError,
  type AssetBuilds,
  type CatalogProjection
} from "@jolly-pixel/asset-server";
import { SCRIPT_KIND } from "@jolly-pixel/scripting";

// Import Internal Dependencies
import { GameBuildError } from "../errors/GameBuildError.ts";
import { NoStartSceneError } from "../errors/NoStartSceneError.ts";
import { GAME_URL_PATH } from "../routes/gameRoutes.ts";
import {
  SCENE_KIND,
  gameImports,
  gameManifest,
  type GameManifestData
} from "../manifest/GameManifest.ts";
import { GameModule } from "../manifest/GameModule.ts";
import type { ProjectGameSettings } from "../settings/GameSettings.ts";
import type { PhysicsModules } from "./PhysicsModules.ts";
import { PlayerPage } from "./PlayerPage.ts";

// CONSTANTS
export const REVALIDATED_ARTIFACT = "private, no-cache";
const kGameBase = `..${GAME_URL_PATH}`;
const kImmutable = "private, max-age=31536000, immutable";

export interface GameBackend {
  readonly catalog: CatalogProjection;
  readonly builds: AssetBuilds;
}

export interface GameArtifact {
  readonly type: string;
  readonly bytes: Uint8Array;
  readonly cacheControl: string;
}

export interface PlayableGameOptions {
  backend: GameBackend;
  settings: ProjectGameSettings;
  physicsModules: PhysicsModules;
  /**
   * Whether the player may load the asset.
   */
  opens: (record: AssetRecord) => boolean;
}

export class PlayableGame {
  #backend: GameBackend;
  #settings: ProjectGameSettings;
  #physicsModules: PhysicsModules;
  #opens: (record: AssetRecord) => boolean;

  constructor(
    options: PlayableGameOptions
  ) {
    this.#backend = options.backend;
    this.#settings = options.settings;
    this.#physicsModules = options.physicsModules;
    this.#opens = options.opens;
  }

  manifest(
    start: string | null = this.#settings.game.start
  ): GameManifestData {
    if (start === null) {
      throw new NoStartSceneError();
    }
    const scene = this.#readable(start);
    if (!scene.hasKind(SCENE_KIND)) {
      throw new UnknownAssetError(start);
    }

    return gameManifest(start, this.#records(), this.#settings);
  }

  playPage(
    html: string
  ): string {
    return PlayerPage.parse(html)
      .withImports(gameImports(this.#records(), this.#settings, kGameBase))
      .toString();
  }

  async artifact(
    assetId: string,
    revision: string | undefined
  ): Promise<GameArtifact> {
    const record = this.#readable(assetId);
    const built = await this.#backend.builds.build(assetId);
    if (!built.ok) {
      throw new GameBuildError(record.path.toString(), built.val);
    }

    return {
      type: built.val.type,
      bytes: built.val.bytes,
      cacheControl: record.revision === revision ? kImmutable : REVALIDATED_ARTIFACT
    };
  }

  module(
    path: string,
    revision: string | undefined
  ): Promise<GameArtifact> {
    const script = GameModule.parse(path)?.script;
    const record = script === undefined ?
      undefined :
      this.#backend.catalog.catalog.findByPath(script);
    if (record === undefined || !record.hasKind(SCRIPT_KIND)) {
      return Promise.reject(new UnknownAssetError(path));
    }

    return this.artifact(record.id.value, revision);
  }

  async physicsModule(): Promise<GameArtifact> {
    return {
      type: "text/javascript",
      bytes: await this.#physicsModules.module(this.#settings.physics.engine),
      cacheControl: REVALIDATED_ARTIFACT
    };
  }

  #records(): AssetRecord[] {
    return Array.from(this.#backend.catalog.catalog)
      .filter((record) => this.#opens(record));
  }

  #readable(
    assetId: string
  ): AssetRecord {
    const record = this.#backend.catalog.record(assetId);
    if (record === undefined || !this.#opens(record)) {
      throw new UnknownAssetError(assetId);
    }

    return record;
  }
}
