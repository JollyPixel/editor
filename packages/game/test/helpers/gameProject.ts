// Import Third-party Dependencies
import type {
  AssetRecord,
  AssetReferenceData
} from "@jolly-pixel/asset";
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
import { BUILT_IN_PHYSICS_ONLY } from "#src/play/PhysicsModules.ts";
import { PlayableGame } from "#src/play/PlayableGame.ts";
import { MOON_SETTINGS } from "./gameSettings.ts";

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

export class GameProject implements AsyncDisposable {
  static async open(): Promise<GameProject> {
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

    return new GameProject(backend, eventStore);
  }

  readonly backend: AssetBackend;
  #eventStore: EventStore.EventStore;

  constructor(
    backend: AssetBackend,
    eventStore: EventStore.EventStore
  ) {
    this.backend = backend;
    this.#eventStore = eventStore;
  }

  playable(
    opens: (record: AssetRecord) => boolean = () => true,
    start: string | null = null
  ): PlayableGame {
    return new PlayableGame({
      backend: this.backend,
      settings: {
        ...MOON_SETTINGS,
        game: { start }
      },
      physicsModules: BUILT_IN_PHYSICS_ONLY,
      opens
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
