// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  regionLayout,
  type RegionLayout
} from "../../view/chunks/RegionLayout.ts";
import { VOXEL_MAP_ASSET } from "./VoxelMapSource.ts";

export class ProjectVoxelOptions {
  static readonly DEFAULT = new ProjectVoxelOptions(undefined);

  readonly regions: RegionLayout;
  readonly singleDrawMaxFaces: number;

  constructor(
    runtimeOptions: unknown
  ) {
    const kinds = Systems.isJSONObject(runtimeOptions) ? runtimeOptions : {};
    const options = kinds[VOXEL_MAP_ASSET.kind.value];
    const {
      regions,
      singleDrawMaxFaces
    } = Systems.isJSONObject(options) ? options : {};

    this.regions = regionLayout(regions) ?? "off";
    this.singleDrawMaxFaces = typeof singleDrawMaxFaces === "number" ?
      singleDrawMaxFaces :
      0;
  }
}
