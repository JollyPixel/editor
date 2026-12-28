// Import Third-party Dependencies
import type { AssetRecord } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { GameExportError } from "../errors/GameExportError.ts";
import { PhysicsPackageError } from "../errors/PhysicsPackageError.ts";
import {
  GAME_MANIFEST_FILE,
  SCENE_KIND,
  artifactPath,
  gameImports,
  gameManifest
} from "../manifest/GameManifest.ts";
import type { PhysicsModules } from "../play/PhysicsModules.ts";
import type { GameBackend } from "../play/PlayableGame.ts";
import { PLAYER_PAGE_FILE } from "../play/playPage.ts";
import { PlayerPage } from "../play/PlayerPage.ts";
import {
  GAME_ROUTES,
  type GameExportAssets
} from "../routes/gameRoutes.ts";
import {
  isBuiltInPhysics,
  type PhysicsEngine,
  type ProjectGameSettings
} from "../settings/GameSettings.ts";
import { GameAssets } from "./GameAssets.ts";
import type {
  PlayerBundle,
  PlayerFile
} from "./PlayerBundle.ts";
import { ZipStream } from "./ZipStream.ts";

// CONSTANTS
const kExportBase = "./";

export interface GameArchiveOptions {
  backend: GameBackend;
  settings: ProjectGameSettings;
  physicsModules: PhysicsModules;
}

export class GameArchive {
  #backend: GameBackend;
  #start: string;
  #settings: ProjectGameSettings;
  #physicsModules: PhysicsModules;

  constructor(
    options: GameArchiveOptions
  ) {
    const { backend, settings, physicsModules } = options;
    const { start } = settings.game;
    const record = start === null ? undefined : backend.catalog.record(start);
    if (record === undefined || !record.hasKind(SCENE_KIND)) {
      throw new GameExportError(
        "the project has no default scene: set one before exporting the game"
      );
    }

    this.#backend = backend;
    this.#start = record.id.value;
    this.#settings = settings;
    this.#physicsModules = physicsModules;
  }

  async zip(
    player: () => Promise<PlayerBundle>,
    assets: GameExportAssets
  ): Promise<AsyncGenerator<Uint8Array>> {
    const { engine } = this.#settings.physics;
    const physics = await this.#physicsFiles(engine);
    const { page, files } = (await player()).withPhysics(engine);

    return this.#chunks(page, [...files, ...physics], assets);
  }

  async #physicsFiles(
    engine: PhysicsEngine
  ): Promise<PlayerFile[]> {
    if (isBuiltInPhysics(engine)) {
      return [];
    }

    try {
      return [
        [GAME_ROUTES.physics.path, await this.#physicsModules.module(engine)]
      ];
    }
    catch (error) {
      throw error instanceof PhysicsPackageError ?
        new GameExportError(error.message, { cause: error }) :
        error;
    }
  }

  async* #chunks(
    page: string,
    files: Iterable<PlayerFile>,
    assets: GameExportAssets
  ): AsyncGenerator<Uint8Array> {
    const archive = new ZipStream();
    for (const [name, bytes] of files) {
      yield* archive.add(name, bytes);
    }

    const records: AssetRecord[] = [];
    const reached = new GameAssets(this.#backend, assets);
    for await (const { record, artifact } of reached.builds()) {
      records.push(record);
      yield* archive.add(
        artifactPath(record).file,
        artifact.bytes,
        artifact.type
      );
    }

    yield* archive.add(
      PLAYER_PAGE_FILE,
      new TextEncoder().encode(
        PlayerPage.parse(page)
          .withImports(gameImports(records, this.#settings, kExportBase))
          .toString()
      )
    );
    yield* archive.add(
      GAME_MANIFEST_FILE,
      new TextEncoder().encode(
        JSON.stringify(gameManifest(this.#start, records, this.#settings))
      )
    );
    yield* archive.end();
  }
}
