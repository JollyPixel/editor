// Import Node.js Dependencies
import { randomUUID } from "node:crypto";

// Import Third-party Dependencies
import type {
  APIRequestContext,
  Locator,
  Page
} from "@playwright/test";
import { CatalogClient } from "@jolly-pixel/asset-server/client";
import type { Client } from "@jolly-pixel/network/client";
import { PLAY_PAGE_DIR } from "@jolly-pixel/server";

// Import Internal Dependencies
import { agentClient } from "./golem.ts";

export interface SceneScript {
  scriptId: string;
  behavior: string;
}

export interface SeedComponent {
  type: string;
  data?: Record<string, unknown>;
  assets?: Record<string, { id: string; kind: string; }>;
}

export interface SeedActor {
  name: string;
  component: SeedComponent;
  transform?: Record<"position" | "rotation" | "scale", { x: number; y: number; z: number; }>;
}

// CONSTANTS
const kDefaultCamera: SeedActor = {
  name: "Camera",
  component: {
    type: "Camera",
    data: {
      projectionMode: "perspective"
    }
  }
};

export class GameSeed implements Disposable {
  static async connect(
    request: APIRequestContext,
    baseURL: string
  ): Promise<GameSeed> {
    const client = await agentClient(request, baseURL, "Game seed");

    return new GameSeed(client, await CatalogClient.connect(client));
  }

  #client: Client;
  #catalog: CatalogClient;

  constructor(
    client: Client,
    catalog: CatalogClient
  ) {
    this.#client = client;
    this.#catalog = catalog;
  }

  create(
    path: string,
    content: string
  ): Promise<string> {
    return this.#catalog.create(path, new TextEncoder().encode(content));
  }

  createDefault(
    path: string
  ): Promise<string> {
    return this.#catalog.create(path, null);
  }

  createScene(
    path: string,
    script: SceneScript,
    actors?: readonly SeedActor[]
  ): Promise<string> {
    return this.create(path, sceneSource(script, actors));
  }

  [Symbol.dispose](): void {
    this.#catalog.dispose();
    this.#client.destroy();
  }
}

export class OfflineGameSeed {
  readonly #page: Page;

  constructor(
    page: Page
  ) {
    this.#page = page;
  }

  create(
    path: string,
    content: string
  ): Promise<string> {
    return this.#page.evaluate(async(asset) => {
      const catalog = window.studio?._assets?.catalog;
      if (catalog === undefined) {
        throw new Error("the studio has no catalog yet");
      }

      return catalog.create(
        asset.path,
        new TextEncoder().encode(asset.content)
      );
    }, { path, content });
  }

  createScene(
    path: string,
    script: SceneScript
  ): Promise<string> {
    return this.create(path, sceneSource(script));
  }
}

function sceneSource(
  script: SceneScript,
  actors: readonly SeedActor[] = [kDefaultCamera]
): string {
  return JSON.stringify({
    version: 1,
    environment: {
      background: null,
      environment: {
        kind: "none",
        intensity: 1
      },
      fog: {
        kind: "none"
      }
    },
    actors: [
      ...actors,
      {
        name: script.behavior,
        component: {
          type: "Script",
          data: {
            behavior: script.behavior,
            properties: {}
          },
          assets: {
            script: {
              id: script.scriptId,
              kind: "script"
            }
          }
        }
      }
    ].map(actor)
  });
}

export class PlayerWindow {
  readonly error: Locator;
  readonly #page: Page;

  constructor(
    page: Page
  ) {
    this.#page = page;
    this.error = page.locator("#play-error");
  }

  async play(
    sceneId: string,
    query: Readonly<Record<string, string>> = {}
  ): Promise<void> {
    const search = new URLSearchParams({
      start: sceneId,
      ...query
    });
    await this.#page.goto(`/${PLAY_PAGE_DIR}/?${search}`);
  }
}

function actor(
  { name, component, transform }: SeedActor
): Record<string, unknown> {
  return {
    id: randomUUID(),
    name,
    parentId: null,
    transform,
    components: [{
      id: randomUUID(),
      data: {},
      assets: {},
      ...component
    }]
  };
}
