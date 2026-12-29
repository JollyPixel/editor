// Import Third-party Dependencies
import { TERRAIN_ASSET } from "@jolly-pixel/asset.terrain/client";
import { TERRAIN_DEFINITION } from "@jolly-pixel/asset.terrain/runtime";
import {
  FormRows,
  SharedSceneViewers,
  type SceneComponentKind,
  type SceneComponentPackage
} from "@jolly-pixel/asset.scene/contract";
import type {
  TerrainSettings,
  TerrainSource
} from "@jolly-pixel/terrain.renderer/engine";

// Import Internal Dependencies
import { TerrainViewer } from "../viewer/TerrainViewer.ts";

// CONSTANTS
const kRows = new FormRows<TerrainSettings>();

const kTerrain: SceneComponentKind<TerrainSettings> = {
  definition: TERRAIN_DEFINITION,
  label: "Terrain",
  category: "3d",
  form: () => [
    kRows.boolean(["castShadow"], "Cast shadow"),
    kRows.boolean(["receiveShadow"], "Receive shadow"),
    kRows.boolean(["collision"], "Collision")
  ],
  origin: "corner"
};

export const SCENE_COMPONENTS: SceneComponentPackage = {
  components: [kTerrain],
  assets: [
    {
      descriptor: TERRAIN_ASSET,
      documentKinds: TerrainViewer.kinds,
      open: (session) => new SharedSceneViewers({
        open: (terrainId) => new TerrainViewer({
          assets: session.assets,
          terrainId
        }),
        source: (viewer, hold): TerrainSource => {
          return {
            open: () => viewer.open(hold)
          };
        }
      })
    }
  ]
};
