// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";
import {
  binaryAssetKind,
  createAssetBackend,
  textureAssetKind,
  type AssetBackend,
  type AssetKindHandler,
  type BinaryAssetState
} from "@jolly-pixel/asset-server";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import * as EventStore from "@jolly-pixel/event-store";
import type { ProjectGameSettings } from "@jolly-pixel/game";
import { PhysicsPackages } from "@jolly-pixel/game/node";

// Import Internal Dependencies
import { ProjectGame } from "#src/game/node/ProjectGame.ts";
import {
  DEFAULT_ACCESS,
  ProjectAccess
} from "#src/project/node/ProjectAccess.ts";

// CONSTANTS
export const GAME_SETTINGS: ProjectGameSettings = {
  game: {
    start: null
  },
  physics: {
    engine: "rapier",
    gravity: {
      x: 0,
      y: -1.62,
      z: 0
    }
  },
  loop: {
    fixedFps: 120,
    frameRate: "display",
    maxFps: 60,
    smoothPacing: true
  },
  runtimeOptions: {
    voxelmap: {
      regions: "xy"
    }
  }
};
const kSceneKind: AssetKindHandler<BinaryAssetState> = {
  ...binaryAssetKind,
  kind: "scene",
  extensions: { ".scene.json": "application/json" }
};
const kScriptKind: AssetKindHandler<BinaryAssetState> = {
  ...binaryAssetKind,
  kind: "script",
  extensions: { ".ts": "text/plain" }
};

export interface InstalledPhysics {
  engine: string;
  root: string;
}

export const GAME_ACCESS = ProjectAccess.from({
  ...DEFAULT_ACCESS,
  defaultRole: "player",
  roles: {
    player: {
      "*.$join": "write",
      "*": "read"
    },
    tester: {
      "texture:*": "void",
      "*.$join": "write",
      "*": "read"
    },
    publisher: {
      "studio.$export": "write",
      "*.$join": "write",
      "*": "read"
    }
  }
}, "project.json");

export function playedProject(
  installed?: InstalledPhysics
): ProjectGameSettings & { physicsPackages: PhysicsPackages; } {
  const { physics } = GAME_SETTINGS;

  return {
    ...GAME_SETTINGS,
    physics: {
      ...physics,
      engine: installed?.engine ?? physics.engine
    },
    physicsPackages: new PhysicsPackages(installed?.root ?? import.meta.dirname)
  };
}

export function gameAccount(
  role: string
): Member {
  return {
    id: role,
    username: role,
    role,
    owner: false
  };
}

export class GameProject implements AsyncDisposable {
  static async open(
    installed?: InstalledPhysics
  ): Promise<GameProject> {
    const eventStore = EventStore.persistence.memory();
    const backend = await createAssetBackend({
      source: new MemoryAssetSource(),
      eventStore,
      handlers: [textureAssetKind(), kSceneKind, kScriptKind],
      reconcile: {
        watch: false
      }
    });

    return new GameProject(backend, eventStore, installed);
  }

  readonly backend: AssetBackend;
  readonly game: ProjectGame;
  #eventStore: EventStore.EventStore;

  constructor(
    backend: AssetBackend,
    eventStore: EventStore.EventStore,
    installed?: InstalledPhysics
  ) {
    this.backend = backend;
    this.#eventStore = eventStore;
    this.game = new ProjectGame({
      project: {
        access: GAME_ACCESS,
        ...playedProject(installed)
      },
      backend
    });
  }

  async create(
    path: string,
    content = "{}"
  ): Promise<string> {
    const created = await this.backend.writer.create({
      path,
      data: new TextEncoder().encode(content),
      actor: {
        type: "user",
        id: "alice"
      }
    });

    return created.unwrap().assetId;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.backend.close();
    this.#eventStore.close();
  }
}
