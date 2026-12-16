// Import Internal Dependencies
import {
  LayerNames,
  type LayerNamesJSON
} from "./LayerNames.ts";

export interface ShellProjectJSON {
  layers: LayerNamesJSON;
  voxels: {
    regions: string;
  };
}

export class ShellProject {
  static readonly DEFAULT = new ShellProject({
    layers: LayerNames.NONE.toJSON(),
    voxels: {
      regions: "off"
    }
  });

  readonly layerNames: LayerNames;
  readonly voxelRegions: string;

  constructor(
    json: ShellProjectJSON
  ) {
    this.layerNames = new LayerNames(json.layers);
    this.voxelRegions = json.voxels.regions;
  }
}
