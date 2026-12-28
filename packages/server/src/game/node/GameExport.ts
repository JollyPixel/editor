// Import Node.js Dependencies
import { Readable } from "node:stream";

// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import { GameArchive } from "../GameArchive.ts";
import type {
  GamePlayer,
  PlayerBundle
} from "../GamePlayer.ts";
import type { GameBackend } from "../PlayableGame.ts";
import type { GameSettings } from "../GameManifest.ts";
import type { Project } from "../../project/node/Project.ts";
import { PhysicsPackageError } from "../../project/errors/PhysicsPackageError.ts";
import {
  isBuiltInPhysics,
  type PhysicsEngine
} from "../../project/ProjectSections.ts";
import {
  GAME_ROUTES,
  type GameExportAssets
} from "../api.ts";
import { GameExportError } from "../errors/GameExportError.ts";

// CONSTANTS
const kFileNameSuffix = "-game.zip";

export interface GameExportOptions {
  project: ExportedProject;
  backend: GameBackend;
  player: GamePlayer;
}

type ExportedProject = GameSettings & Pick<
  Project,
  "access" | "game" | "name" | "physicsPackages"
>;

export class GameExport {
  readonly fileName: string;

  #project: ExportedProject;
  #backend: GameBackend;
  #player: GamePlayer;

  constructor(
    options: GameExportOptions
  ) {
    this.#project = options.project;
    this.#backend = options.backend;
    this.#player = options.player;
    this.fileName = `${options.project.name}${kFileNameSuffix}`;
  }

  async export(
    account: Member,
    assets: GameExportAssets
  ): Promise<Readable> {
    this.#project.access.projectRights(account.role).require("export");
    const archive = new GameArchive({
      backend: this.#backend,
      start: this.#project.game.start,
      settings: this.#project
    });

    return Readable.from(
      archive.zip(await this.#bundledPlayer(), assets),
      { objectMode: false }
    );
  }

  async #bundledPlayer(): Promise<PlayerBundle> {
    const { engine } = this.#project.physics;
    if (isBuiltInPhysics(engine)) {
      return this.#player.bundle([engine]);
    }

    const module = await this.#physicsModule(engine);
    const { page, files } = await this.#player.bundle([engine]);

    return {
      page,
      files: new Map([
        ...files,
        [GAME_ROUTES.physics.path, module]
      ])
    };
  }

  async #physicsModule(
    engine: PhysicsEngine
  ): Promise<Uint8Array> {
    try {
      return await this.#project.physicsPackages.module(engine);
    }
    catch (error) {
      throw error instanceof PhysicsPackageError ?
        new GameExportError(error.message, { cause: error }) :
        error;
    }
  }
}
