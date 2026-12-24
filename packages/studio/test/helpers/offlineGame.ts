// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  binaryAssetKind,
  createAssetBackend,
  textureAssetKind,
  type AssetKindHandler,
  type BinaryAssetState
} from "@jolly-pixel/asset-server";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import * as EventStore from "@jolly-pixel/event-store";
import type {
  GameSection,
  PlayerBundle
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { OfflinePlayClient } from "../../src/play/offline/OfflinePlayClient.ts";
import { OfflinePlayHost } from "../../src/play/offline/OfflinePlayHost.ts";
import { MOON_SETTINGS } from "./gameSettings.ts";

// CONSTANTS
const kSceneKind: AssetKindHandler<BinaryAssetState> = {
  ...binaryAssetKind,
  kind: "scene",
  extensions: {
    ".scene.json": "application/json"
  }
};
const kScriptKind: AssetKindHandler<BinaryAssetState> = {
  ...binaryAssetKind,
  kind: "script",
  extensions: {
    ".ts": "text/plain"
  },
  build: {
    type: "text/javascript",
    build: async({ bytes }) => {
      if (new TextDecoder().decode(bytes).includes("lodash")) {
        throw new Error("\"lodash\" cannot be imported");
      }

      return bytes;
    }
  }
};

let sessions = 0;

async function builtPlayer(): Promise<PlayerBundle> {
  return {
    page: "<script type=\"module\" src=\"../assets/play.js\"></script>",
    files: new Map([
      ["assets/play.js", new TextEncoder().encode("play()")]
    ])
  };
}

export async function offlineGame(
  player: () => Promise<PlayerBundle> = builtPlayer
) {
  const offline = `offline-play-${++sessions}`;
  const eventStore = EventStore.persistence.memory();
  const backend = await createAssetBackend({
    source: new MemoryAssetSource(),
    eventStore,
    handlers: [textureAssetKind(), kSceneKind, kScriptKind],
    reconcile: {
      watch: false
    }
  });
  const game: GameSection = { start: null };
  const stop = new OfflinePlayHost({
    backend,
    settings: { game, ...MOON_SETTINGS },
    page: async() => "<html><head></head><body></body></html>",
    player
  }).serve(offline);
  const client = new OfflinePlayClient(offline);

  return {
    offline,
    game,
    stop,
    request: (path: string) => client.request(path),
    async create(
      path: string,
      content = "{}"
    ): Promise<string> {
      const created = await backend.writer.create({
        path,
        data: new TextEncoder().encode(content),
        actor: {
          type: "user",
          id: "offline"
        }
      });

      return created.unwrap().assetId;
    },
    revision(
      assetId: string
    ): string {
      const revision = backend.catalog.record(assetId)?.revision;
      assert.ok(revision);

      return revision;
    },
    async [Symbol.asyncDispose]() {
      client.close();
      stop();
      await backend.close();
      eventStore.close();
    }
  };
}
