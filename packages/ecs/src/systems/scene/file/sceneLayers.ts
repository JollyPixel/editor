// Import Internal Dependencies
import { LayerMask } from "../../../actor/LayerMask.ts";
import type { SceneActorFile } from "./SceneFile.ts";

export function readSceneLayers(
  file: Pick<SceneActorFile, "layers">
): LayerMask {
  return file.layers === undefined ? LayerMask.DEFAULT : new LayerMask(file.layers);
}

export function captureSceneLayers(
  layers: LayerMask
): Pick<SceneActorFile, "layers"> {
  return layers.isDefault ? {} : { layers: layers.bits };
}
