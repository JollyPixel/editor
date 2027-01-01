// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";
import { AssetRoom } from "@jolly-pixel/asset";
import {
  PlayableGame,
  type GameBackend,
  type ProjectGameSettings
} from "@jolly-pixel/game";

// Import Internal Dependencies
import type { Project } from "../../project/node/Project.ts";

export interface ProjectGameOptions {
  project: PlayedProject;
  backend: GameBackend;
}

type PlayedProject = Pick<Project, "access" | "physicsPackages"> & ProjectGameSettings;

export class ProjectGame {
  #project: PlayedProject;
  #backend: GameBackend;

  constructor(
    options: ProjectGameOptions
  ) {
    this.#project = options.project;
    this.#backend = options.backend;
  }

  playable(
    account: Member
  ): PlayableGame {
    const { access, physicsPackages } = this.#project;

    return new PlayableGame({
      backend: this.#backend,
      settings: this.#project,
      physicsModules: physicsPackages,
      opens: (record) => access.opens(
        account.role,
        new AssetRoom(record.kind, record.id).toString()
      )
    });
  }
}
