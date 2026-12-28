// Import Node.js Dependencies
import { Readable } from "node:stream";

// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";
import {
  GAME_ROUTES,
  GameArchive,
  GameExportError,
  PhysicsPackageError,
  isBuiltInPhysics,
  type GameBackend,
  type GameExportAssets,
  type GamePlayer,
  type PhysicsEngine,
  type PlayerBundle,
  type ProjectGameSettings
} from "@jolly-pixel/game";

// Import Internal Dependencies
import type { Project } from "../../project/node/Project.ts";

// CONSTANTS
const kFileNameSuffix = "-game.zip";

export interface GameExportOptions {
  project: ExportedProject;
  backend: GameBackend;
  player: GamePlayer;
}

type ExportedProject = ProjectGameSettings & Pick<
  Project,
  "access" | "name" | "physicsPackages"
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
      return this.#player.bundle();
    }

    const module = await this.#physicsModule(engine);
    const player = await this.#player.bundle();

    return player.withFile(GAME_ROUTES.physics.path, module);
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
