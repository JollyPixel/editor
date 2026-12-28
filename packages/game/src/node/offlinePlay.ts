// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import type {
  Connect,
  Plugin
} from "vite";

// Import Internal Dependencies
import type { GamePlayer } from "../export/GamePlayer.ts";
import {
  PLAYER_ARCHIVE_PATH,
  zipPlayer
} from "../export/PlayerArchive.ts";
import { PLAY_ROOT } from "../offline/protocol.ts";
import { PLAY_WORKER_PATH } from "../play/playPage.ts";
import {
  OnDemandBuild,
  PRODUCTION_BUILD,
  type BuildOutput
} from "./OnDemandBuild.ts";
import { PLAYER_ROOT } from "./playerSources.ts";

// CONSTANTS
const kWorkerEntry = "src/offline/playWorker.ts";

export function offlinePlay(
  player: GamePlayer
): Plugin {
  const worker = new OnDemandBuild({
    config: {
      ...PRODUCTION_BUILD,
      root: PLAYER_ROOT,
      build: {
        emptyOutDir: false,
        lib: {
          entry: path.join(PLAYER_ROOT, kWorkerEntry),
          formats: ["iife"],
          name: "jollyPlayWorker",
          fileName: () => PLAY_WORKER_PATH
        }
      }
    },
    read: scriptCode
  });
  let outDir = "";

  async function archive(): Promise<Uint8Array> {
    return zipPlayer(await player.bundle());
  }

  return {
    name: "game-offline-play",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use(serveBuilt(
        PLAY_WORKER_PATH,
        "text/javascript",
        () => worker.result()
      ));
      server.middlewares.use(serveBuilt(
        PLAYER_ARCHIVE_PATH,
        "application/zip",
        archive
      ));
    },
    async generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: PLAY_WORKER_PATH,
        source: await worker.result()
      });
    },
    async writeBundle() {
      const file = path.join(outDir, PLAYER_ARCHIVE_PATH);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, await archive());
    }
  };
}

function serveBuilt(
  file: string,
  contentType: string,
  produce: () => Promise<string | Uint8Array>
): Connect.NextHandleFunction {
  return (request, response, next) => {
    const { pathname } = new URL(request.url ?? "/", PLAY_ROOT);
    if (!pathname.endsWith(`/${file}`)) {
      next();

      return;
    }

    produce().then(
      (body) => {
        response.setHeader("content-type", contentType);
        response.setHeader("cache-control", "no-store");
        response.end(body);
      },
      next
    );
  };
}

function scriptCode(
  output: BuildOutput
): string {
  const [chunk] = output;
  if (chunk.type !== "chunk") {
    throw new Error("the play worker build emitted no script");
  }

  return chunk.code;
}
