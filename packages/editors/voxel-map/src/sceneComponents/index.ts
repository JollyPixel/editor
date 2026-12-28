// Import Third-party Dependencies
import { REGION_LAYOUT_OPTIONS } from "@jolly-pixel/asset.voxel-map";
import { VOXEL_MAP_ASSET } from "@jolly-pixel/asset.voxel-map/client";
import {
  FormRows,
  SharedSceneViewers,
  type SceneComponentKind,
  type SceneComponentPackage
} from "@jolly-pixel/asset.scene/contract";
import type {
  VoxelMapSettings,
  VoxelMapSource
} from "@jolly-pixel/voxel.renderer/engine";
import { VOXEL_MAP_DEFINITION } from "@jolly-pixel/asset.voxel-map/runtime";

// Import Internal Dependencies
import { VoxelMapViewer } from "../viewer/VoxelMapViewer.ts";

// CONSTANTS
const kRows = new FormRows<VoxelMapSettings>();

const kVoxelMap: SceneComponentKind<VoxelMapSettings> = {
  definition: VOXEL_MAP_DEFINITION,
  label: "Voxel map",
  category: "3d",
  form: () => [
    kRows.boolean(["castShadow"], "Cast shadow"),
    kRows.boolean(["receiveShadow"], "Receive shadow"),
    kRows.number(["ambientOcclusion"], "Ambient occlusion", {
      min: 0,
      max: 1,
      step: 0.05
    }),
    kRows.number(["singleDrawMaxFaces"], "Single draw face limit", {
      min: 0,
      max: 1024,
      step: 1,
      auto: {
        value: "project",
        label: "Follow project face limit"
      }
    }),
    kRows.choice(["regions"], "Rendering regions", [
      { value: "project", label: "Follow project" },
      ...REGION_LAYOUT_OPTIONS
    ]),
    kRows.boolean(["collision"], "Collision")
  ],
  anchorAsset: "map",
  origin: "corner"
};

export const SCENE_COMPONENTS: SceneComponentPackage = {
  components: [kVoxelMap],
  assets: [
    {
      descriptor: VOXEL_MAP_ASSET,
      documentKinds: VoxelMapViewer.kinds,
      open: (session) => new SharedSceneViewers({
        open: (mapId) => new VoxelMapViewer({
          assets: session.assets,
          catalog: session.catalog,
          mapId
        }),
        source: (viewer, hold): VoxelMapSource => {
          return {
            document: viewer.document,
            attach: (view) => hold(viewer.attach(view))
          };
        }
      })
    }
  ]
};
