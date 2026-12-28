// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";
import type { AssetReferenceData } from "@jolly-pixel/asset";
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

// Import Internal Dependencies
import type { GameSettings } from "#src/game/GameManifest.ts";
import { ProjectGame } from "#src/game/node/ProjectGame.ts";
import { PhysicsPackages } from "#src/project/node/PhysicsPackages.ts";
import {
  DEFAULT_ACCESS,
  ProjectAccess
} from "#src/project/node/ProjectAccess.ts";

// CONSTANTS
export const GAME_SETTINGS: GameSettings = {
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
): GameSettings & { physicsPackages: PhysicsPackages; } {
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

function usingKind(
  kind: string
): AssetKindHandler<BinaryAssetState> {
  return {
    ...binaryAssetKind,
    kind,
    extensions: { [`.${kind}.json`]: "application/json" },
    dependencies: (state) => (state.bytes.byteLength === 0 ?
      [] :
      JSON.parse(new TextDecoder().decode(state.bytes)).uses ?? [])
  };
}

function scriptKind(): AssetKindHandler<BinaryAssetState> {
  return {
    ...binaryAssetKind,
    kind: "script",
    extensions: {
      ".ts": "text/plain",
      ".js": "text/javascript"
    },
    build: {
      type: "text/javascript",
      build: (state) => (
        new TextDecoder().decode(state.bytes).includes("lodash") ?
          Promise.reject(new Error("\"lodash\" cannot be imported")) :
          Promise.resolve(state.bytes)
      )
    }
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
      handlers: [
        textureAssetKind(),
        usingKind("scene"),
        usingKind("blockset"),
        {
          ...usingKind("figure"),
          build: {
            build: (_state, content) => Promise.resolve(content),
            dependencies: () => []
          }
        },
        {
          ...usingKind("voxelmap"),
          build: undefined
        },
        {
          ...binaryAssetKind,
          kind: "model",
          extensions: { ".obj": "model/obj" }
        },
        scriptKind()
      ],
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

  createUsing(
    path: string,
    ...uses: AssetReferenceData[]
  ): Promise<string> {
    return this.create(path, JSON.stringify({ uses }));
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.backend.close();
    this.#eventStore.close();
  }
}
