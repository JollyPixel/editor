// Import Third-party Dependencies
import type { AssetRecord } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { GameExportError } from "../errors/GameExportError.ts";
import {
  GAME_MANIFEST_FILE,
  SCENE_KIND,
  artifactPath,
  gameImports,
  gameManifest
} from "../manifest/GameManifest.ts";
import type { GameBackend } from "../play/PlayableGame.ts";
import { PLAYER_PAGE_FILE } from "../play/playPage.ts";
import { PlayerPage } from "../play/PlayerPage.ts";
import type { GameExportAssets } from "../routes/gameRoutes.ts";
import type { ProjectGameSettings } from "../settings/GameSettings.ts";
import { GameAssets } from "./GameAssets.ts";
import type { PlayerBundle } from "./PlayerBundle.ts";
import { ZipStream } from "./ZipStream.ts";

// CONSTANTS
const kExportBase = "./";

export interface GameArchiveOptions {
  backend: GameBackend;
  settings: ProjectGameSettings;
}

export class GameArchive {
  #backend: GameBackend;
  #start: string;
  #settings: ProjectGameSettings;

  constructor(
    options: GameArchiveOptions
  ) {
    const { backend, settings } = options;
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
  }

  async* zip(
    player: PlayerBundle,
    assets: GameExportAssets
  ): AsyncGenerator<Uint8Array> {
    const { page, files } = player.withPhysics(this.#settings.physics.engine);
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
