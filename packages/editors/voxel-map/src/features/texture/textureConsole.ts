// Import Third-party Dependencies
import {
  bindProperty,
  type CommandConsole,
  type RegistrationHandle
} from "@jolly-pixel/console";
import { pixelArtConsole } from "@jolly-pixel/editor.pixel-art";

// Import Internal Dependencies
import type { VoxelMapEditing } from "../../editing/VoxelMapEditing.ts";

export type TextureConsoleContext = Pick<VoxelMapEditing, "state">;

export function textureConsole(
  commands: CommandConsole,
  { state }: TextureConsoleContext
): RegistrationHandle {
  const namespace = commands.registerNamespace("texture", {
    description: "Blockset texture panel"
  });

  namespace.registerVariable("uvSync", {
    type: "enum",
    description: "Live rewrites the blocks while a UV is dragged, " +
      "commit only once it is dropped",
    enumValues: state.uvSync.values,
    ...bindProperty(state.uvSync, "value")
  });

  namespace.registerVariable("tabs", {
    type: "enum",
    description: "Blockset tabs drawn as labelled tabs or as a thin line",
    enumValues: state.textureTabs.values,
    ...bindProperty(state.textureTabs, "value")
  });

  return namespace;
}

export function textureShortcutsConsole(
  commands: CommandConsole,
  { state }: TextureConsoleContext
): RegistrationHandle {
  return pixelArtConsole(commands, {
    keyBindingSettings: state.pixelArtKeyBindings,
    uvNets: state.uvNets
  });
}
