// Import Node.js Dependencies
import { Readable } from "node:stream";

// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";
import {
  GameArchive,
  type GameBackend,
  type GameExportAssets,
  type GamePlayer,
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
      settings: this.#project,
      physicsModules: this.#project.physicsPackages
    });

    return Readable.from(
      await archive.zip(() => this.#player.bundle(), assets),
      { objectMode: false }
    );
  }
}
