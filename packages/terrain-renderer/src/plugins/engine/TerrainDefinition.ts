// Import Third-party Dependencies
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { TerrainReader } from "../../terrain/Terrain.ts";
import type { TerrainCollider } from "../../view/collision/TerrainCollider.ts";
import { TerrainRenderer } from "./TerrainRenderer.ts";
import {
  TERRAIN_SOURCE,
  type TerrainSource
} from "./TerrainSource.ts";

export interface TerrainSettings {
  castShadow: boolean;
  receiveShadow: boolean;
  collision: boolean;
}

export interface TerrainDefinitionOptions {
  collider?: (
    actor: Actor<any>,
    terrain: TerrainReader
  ) => TerrainCollider;
}

export type TerrainAssets = {
  terrain: TerrainSource;
};

// CONSTANTS
export const TERRAIN_DEFAULTS = {
  castShadow: false,
  receiveShadow: false,
  collision: false
} as const satisfies TerrainSettings;

export class TerrainDefinition implements Systems.ComponentDefinition<
  TerrainSettings,
  TerrainRenderer,
  TerrainAssets
> {
  readonly type = "Terrain";
  readonly className = "TerrainRenderer";
  readonly assets = {
    terrain: TERRAIN_SOURCE
  };

  #collider: TerrainDefinitionOptions["collider"];

  constructor(
    options: TerrainDefinitionOptions = {}
  ) {
    this.#collider = options.collider;
  }

  parse(
    data: Readonly<Systems.JSONObject>
  ): TerrainSettings {
    const fields = new Systems.ComponentData(data);

    return {
      castShadow: fields.boolean(
        "castShadow",
        TERRAIN_DEFAULTS.castShadow
      ),
      receiveShadow: fields.boolean(
        "receiveShadow",
        TERRAIN_DEFAULTS.receiveShadow
      ),
      collision: fields.boolean(
        "collision",
        TERRAIN_DEFAULTS.collision
      )
    };
  }

  create(
    actor: Actor<any>,
    data: TerrainSettings,
    context: Systems.ComponentContext<TerrainAssets>
  ): TerrainRenderer | null {
    const source = context.assets.resolve("terrain");
    if (source === null) {
      return null;
    }

    const opened = source.open();
    const collides = data.collision && context.mode === "play";
    const collider = collides ?
      this.#collider?.(actor, opened.terrain) :
      undefined;
    const renderer = actor.addComponentAndGet(TerrainRenderer, {
      terrain: opened.terrain,
      changes: opened.changes,
      follow: (chunk) => {
        opened.follow(chunk);
        collider?.follow(chunk);
      }
    });
    renderer.addTeardown(opened.attach(renderer.view));
    renderer.addTeardown(() => collider?.dispose());
    renderer.addTeardown(actor.world.keepAlive(() => opened.decoding));
    this.apply(renderer, data);

    return renderer;
  }

  apply(
    renderer: TerrainRenderer,
    data: TerrainSettings
  ): void {
    renderer.view.castShadow = data.castShadow;
    renderer.view.receiveShadow = data.receiveShadow;
  }
}
