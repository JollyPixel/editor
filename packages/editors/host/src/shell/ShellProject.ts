// Import Internal Dependencies
import {
  LayerNames,
  type LayerNamesJSON
} from "./LayerNames.ts";

export type RuntimeOptions = Readonly<Record<string, unknown>>;

export interface ShellProjectJSON {
  layers: LayerNamesJSON;
  runtimeOptions: RuntimeOptions;
}

export class ShellProject {
  static readonly DEFAULT = new ShellProject({
    layers: LayerNames.NONE.toJSON(),
    runtimeOptions: {}
  });

  readonly layerNames: LayerNames;
  readonly runtimeOptions: RuntimeOptions;

  constructor(
    json: ShellProjectJSON
  ) {
    this.layerNames = new LayerNames(json.layers);
    this.runtimeOptions = structuredClone(json.runtimeOptions);
  }
}
