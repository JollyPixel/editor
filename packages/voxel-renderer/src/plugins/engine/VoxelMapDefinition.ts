// Import Third-party Dependencies
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { VoxelColliderFactory } from "../../view/collision/VoxelCollider.ts";
import { regionLayout } from "../../view/chunks/RegionLayout.ts";
import {
  VoxelRenderer,
  type VoxelRendererFaceLimit,
  type VoxelRendererRegions
} from "./VoxelRenderer.ts";
import { VoxelMapAnchors } from "./VoxelMapAnchors.ts";
import {
  VOXEL_MAP_ASSET,
  type VoxelMapSource
} from "./VoxelMapSource.ts";

export interface VoxelMapSettings {
  castShadow: boolean;
  receiveShadow: boolean;
  ambientOcclusion: number;
  singleDrawMaxFaces: VoxelRendererFaceLimit;
  regions: VoxelRendererRegions;
  collision: boolean;
  layers: Readonly<Record<string, boolean>>;
}

export interface VoxelMapDefinitionOptions {
  collider?: (actor: Actor<any>) => VoxelColliderFactory;
}

export type VoxelMapAssets = {
  map: VoxelMapSource;
};

// CONSTANTS
export const VOXEL_MAP_DEFAULTS = {
  castShadow: false,
  receiveShadow: false,
  ambientOcclusion: 0,
  singleDrawMaxFaces: "project",
  regions: "project",
  collision: false,
  layers: {}
} as const satisfies VoxelMapSettings;

export class VoxelMapDefinition implements Systems.ComponentDefinition<
  VoxelMapSettings,
  VoxelRenderer,
  VoxelMapAssets
> {
  readonly type = "VoxelMap";
  readonly className = "VoxelRenderer";
  readonly assets = {
    map: VOXEL_MAP_ASSET
  };

  #collider: VoxelMapDefinitionOptions["collider"];

  constructor(
    options: VoxelMapDefinitionOptions = {}
  ) {
    this.#collider = options.collider;
  }

  parse(
    data: Readonly<Systems.JSONObject>
  ): VoxelMapSettings {
    const fields = new Systems.ComponentData(data);

    return {
      castShadow: fields.boolean(
        "castShadow",
        VOXEL_MAP_DEFAULTS.castShadow
      ),
      receiveShadow: fields.boolean(
        "receiveShadow",
        VOXEL_MAP_DEFAULTS.receiveShadow
      ),
      ambientOcclusion: fields.number(
        "ambientOcclusion",
        VOXEL_MAP_DEFAULTS.ambientOcclusion
      ),
      singleDrawMaxFaces: typeof data.singleDrawMaxFaces === "number" ?
        data.singleDrawMaxFaces :
        VOXEL_MAP_DEFAULTS.singleDrawMaxFaces,
      regions: regionLayout(data.regions) ?? VOXEL_MAP_DEFAULTS.regions,
      collision: fields.boolean(
        "collision",
        VOXEL_MAP_DEFAULTS.collision
      ),
      layers: parseLayers(data.layers)
    };
  }

  create(
    actor: Actor<any>,
    data: VoxelMapSettings,
    context: Systems.ComponentContext<VoxelMapAssets>
  ): VoxelRenderer | null {
    const map = context.assets.resolve("map");
    if (map === null) {
      return null;
    }

    const collides = data.collision && context.mode === "play";
    const renderer = actor.addComponentAndGet(VoxelRenderer, {
      document: map.document,
      collider: collides ? this.#collider?.(actor) : undefined
    });
    renderer.addTeardown(
      map.attach(renderer.view)
    );
    this.apply(renderer, data);

    return renderer;
  }

  apply(
    renderer: VoxelRenderer,
    data: VoxelMapSettings
  ): void {
    const { lighting, layerVisibility } = renderer.view;

    renderer.singleDrawMaxFaces = data.singleDrawMaxFaces;
    renderer.regions = data.regions;
    lighting.castShadow = data.castShadow;
    lighting.receiveShadow = data.receiveShadow;
    lighting.ambientOcclusion = data.ambientOcclusion;

    for (const layerName of [...layerVisibility.overrides.keys()]) {
      if (!Object.hasOwn(data.layers, layerName)) {
        layerVisibility.reset(layerName);
      }
    }
    for (const [layerName, visible] of Object.entries(data.layers)) {
      layerVisibility.override(layerName, visible);
    }
  }

  anchors(
    renderer: VoxelRenderer
  ): VoxelMapAnchors {
    return new VoxelMapAnchors(renderer.document);
  }
}

function parseLayers(
  value: Systems.JSONValue | undefined
): Record<string, boolean> {
  if (!Systems.isJSONObject(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, boolean] => typeof entry[1] === "boolean"
    )
  );
}
