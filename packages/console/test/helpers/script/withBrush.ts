// Import Internal Dependencies
import {
  CommandConsole,
  bindProperty
} from "#src/index.ts";
import { stubCommands } from "../registry/stubs.ts";

export interface Brush {
  theme: "dark" | "light";
  size: number;
  mode: "build" | "replace";
  ghost: boolean;
  label: string;
}

export interface BrushSetup {
  commands: CommandConsole;
  brush: Brush;
  writes: string[];
}

export function withBrush(): BrushSetup {
  const commands = new CommandConsole();
  const writes: string[] = [];
  const brush = new Proxy<Brush>({
    theme: "dark",
    size: 1,
    mode: "build",
    ghost: true,
    label: "main brush"
  }, {
    set: (target, key, value) => {
      writes.push(`${String(key)}=${value}`);

      return Reflect.set(target, key, value);
    }
  });

  commands.registerVariable("theme", {
    type: "enum",
    description: "Ambient theme",
    enumValues: ["dark", "light"],
    ...bindProperty(brush, "theme")
  });
  stubCommands(commands.registerNamespace("audio"), { mute: "" });

  const namespace = commands.registerNamespace("brush", {
    description: "Voxel brush"
  });
  namespace.registerVariable("size", {
    type: "number",
    description: "Brush size in voxels",
    get: () => brush.size,
    set: (size) => {
      if (size > 16) {
        return false;
      }
      brush.size = size;

      return undefined;
    }
  });
  namespace.registerVariable("mode", {
    type: "enum",
    description: "",
    enumValues: ["build", "replace"],
    ...bindProperty(brush, "mode")
  });
  namespace.registerVariable("ghost", {
    type: "boolean",
    description: "Preview the block under the cursor",
    ...bindProperty(brush, "ghost")
  });
  namespace.registerVariable("label", {
    type: "string",
    description: "Name shown in the toolbar",
    get: () => brush.label,
    set: async(label) => {
      await Promise.resolve();
      brush.label = label;
    }
  });

  return {
    commands,
    brush,
    writes
  };
}
