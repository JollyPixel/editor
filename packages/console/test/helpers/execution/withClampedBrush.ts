// Import Internal Dependencies
import {
  CommandConsole,
  bindProperty,
  type ConsoleNamespace
} from "#src/index.ts";

export interface ClampedBrush {
  size: number;
  mode: "build" | "rotateY";
}

export interface ClampedBrushSetup {
  commands: CommandConsole;
  namespace: ConsoleNamespace;
  brush: ClampedBrush;
}

export function withClampedBrush(): ClampedBrushSetup {
  const commands = new CommandConsole();
  const namespace = commands.registerNamespace("brush");
  let size = 1;
  const brush: ClampedBrush = {
    mode: "build",
    get size() {
      return size;
    },
    set size(value) {
      size = Math.min(Math.max(value, 1), 16);
    }
  };
  namespace.registerVariable("size", {
    type: "number",
    description: "Brush size",
    ...bindProperty(brush, "size")
  });
  namespace.registerVariable("mode", {
    type: "enum",
    description: "",
    enumValues: ["build", "rotateY"],
    ...bindProperty(brush, "mode")
  });

  return {
    commands,
    namespace,
    brush
  };
}
