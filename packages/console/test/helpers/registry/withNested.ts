// Import Internal Dependencies
import { CommandConsole } from "#src/index.ts";
import { bindVariables } from "./stubs.ts";

export interface NestedSetup {
  commands: CommandConsole;
  bindings: { undo: string; redo: string; };
  resets: string[];
}

export function withNested(): NestedSetup {
  const commands = new CommandConsole();
  const resets: string[] = [];

  const keybinds = commands.registerNamespace("pixelart.keybinds", {
    description: "Pixel-art keyboard shortcuts"
  });
  const bindings = bindVariables(keybinds, {
    undo: "mod+z",
    redo: "mod+y"
  });
  bindVariables(commands.registerNamespace("pixelart.preview"), { rotate: false });
  const brush = commands.registerNamespace("brush");
  for (const [name, namespace] of Object.entries({ "pixelart.keybinds": keybinds, brush })) {
    namespace.registerCommand("reset", {
      description: "Restore the defaults",
      execute: () => {
        resets.push(name);
      }
    });
  }

  return {
    commands,
    bindings,
    resets
  };
}
