// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";
import { AssetRoom } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { Project } from "../../project/node/Project.ts";
import type { GameSettings } from "../GameManifest.ts";
import {
  PlayableGame,
  REVALIDATED_ARTIFACT,
  type GameArtifact,
  type GameBackend
} from "../PlayableGame.ts";

export interface ProjectGameOptions {
  project: PlayedProject;
  backend: GameBackend;
}

type PlayedProject = Pick<Project, "access" | "physicsPackages"> & GameSettings;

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
    const { access } = this.#project;

    return new PlayableGame({
      backend: this.#backend,
      settings: this.#project,
      opens: (record) => access.opens(
        account.role,
        new AssetRoom(record.kind, record.id).toString()
      )
    });
  }

  async physicsModule(): Promise<GameArtifact> {
    const { physics, physicsPackages } = this.#project;

    return {
      type: "text/javascript",
      bytes: await physicsPackages.module(physics.engine),
      cacheControl: REVALIDATED_ARTIFACT
    };
  }
}
