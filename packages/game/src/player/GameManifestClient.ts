// Import Third-party Dependencies
import {
  AssetPath,
  type AssetCatalog
} from "@jolly-pixel/asset";
import * as z from "zod";

// Import Internal Dependencies
import {
  GAME_MANIFEST_FILE,
  gameManifestSchema
} from "../manifest/GameManifest.ts";
import { GAME_ROUTES } from "../routes/gameRoutes.ts";
import type { GameSettings } from "../settings/GameSettings.ts";
import { GameLoadError } from "../errors/GameLoadError.ts";

// CONSTANTS
const kManifestPath = new AssetPath(GAME_MANIFEST_FILE);
const kFailureSchema = z.object({
  message: z.string()
});

type GameManifest = z.output<typeof gameManifestSchema>;

export interface Game extends GameSettings {
  readonly start: string;
  /**
   * Records at their project paths.
   */
  readonly catalog: AssetCatalog;

  resolveURL(
    url: string
  ): string;
}

export interface GameManifestClientOptions {
  /**
   * Base URL of the game, with a trailing slash.
   */
  url: string | URL;
  /**
   * @default globalThis.fetch
   */
  fetch?: typeof fetch;
}

export class GameManifestClient {
  #url: URL;
  #fetch: typeof fetch;

  constructor(
    options: GameManifestClientOptions
  ) {
    this.#url = new URL(options.url);
    this.#fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  load(
    start: string | null
  ): Promise<Game> {
    const url = new URL(GAME_ROUTES.manifest.path, this.#url);
    if (start !== null) {
      url.searchParams.set("start", start);
    }

    return this.#load(url);
  }

  loadExported(): Promise<Game> {
    return this.#load(new URL(GAME_MANIFEST_FILE, this.#url));
  }

  async #load(
    url: URL
  ): Promise<Game> {
    const response = await this.#fetch(url);
    if (!response.ok) {
      const failure = kFailureSchema.safeParse(
        await response.json().catch(() => null)
      );

      throw new GameLoadError(failure.data?.message ?? response.statusText);
    }

    return this.#game(gameManifestSchema.parse(await response.json()));
  }

  #game(
    manifest: GameManifest
  ): Game {
    const urls = new Map<string, string>();
    for (const record of manifest.assets) {
      const artifact = manifest.artifacts[record.id.value];
      if (artifact !== undefined) {
        urls.set(
          projectPath(record.path.toString()),
          new URL(artifact, this.#url).href
        );
      }
    }

    return {
      start: manifest.start,
      catalog: manifest.assets,
      physics: manifest.physics,
      loop: manifest.loop,
      runtimeOptions: manifest.runtimeOptions,
      resolveURL: (url) => urls.get(projectPath(url)) ?? url
    };
  }
}

function projectPath(
  url: string
): string {
  return URL.canParse(url) ?
    url :
    kManifestPath.resolve(url).toString();
}
