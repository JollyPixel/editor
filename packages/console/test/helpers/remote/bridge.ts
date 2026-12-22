// Import Node.js Dependencies
import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  CommandConsole,
  ConsoleMirror,
  ConsoleServer,
  bindProperty
} from "#src/index.ts";
import { stubCommands } from "../registry/stubs.ts";

export interface FrameBrush {
  size: number;
  weights: number[];
  aborted: boolean;
}

export interface BridgeOptions {
  shell?: CommandConsole;
  active?: boolean;
}

export interface Bridge {
  frame: CommandConsole;
  shell: CommandConsole;
  brush: FrameBrush;
  port: MessagePort;
  server: ConsoleServer;
  mirror: ConsoleMirror;
  conflicts: string[];
}

export async function until(
  predicate: () => boolean
): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (predicate()) {
      return;
    }
    await setImmediate();
  }
  assert.fail("condition never held");
}

export async function bridge(
  context: TestContext,
  options: BridgeOptions = {}
): Promise<Bridge> {
  const { shell = new CommandConsole(), active = true } = options;
  const brush: FrameBrush = {
    size: 1,
    weights: [1, 2],
    aborted: false
  };
  const frame = frameConsole(brush);
  const { port1, port2 } = new MessageChannel();
  const conflicts: string[] = [];
  const server = new ConsoleServer(frame, port1);
  const mirror = new ConsoleMirror(port2, shell, {
    onConflict: (namespace) => conflicts.push(namespace)
  });
  context.after(() => {
    mirror.close();
    server.close();
  });
  if (active) {
    mirror.active = true;
    await until(() => shell.registry.namespace("brush") !== undefined);
  }

  return {
    frame,
    shell,
    brush,
    port: port2,
    server,
    mirror,
    conflicts
  };
}

function frameConsole(
  brush: FrameBrush
): CommandConsole {
  const commands = new CommandConsole();
  stubCommands(commands, { "frame-only": "" });
  const namespace = commands.registerNamespace("brush", {
    description: "Voxel brush"
  });
  namespace.registerVariable("size", {
    type: "number",
    description: "Brush size",
    get: () => brush.size,
    set: (size) => {
      if (size < 0) {
        return false;
      }
      brush.size = Math.min(size, 16);

      return undefined;
    }
  });
  namespace.registerVariable("weights", {
    type: "number[]",
    description: "",
    ...bindProperty(brush, "weights")
  });
  namespace.registerVariable("mode", {
    type: "enum",
    description: "Brush mode",
    enumValues: ["build", "replace"],
    get: () => "build",
    set: () => {
      throw new Error("mode is locked");
    }
  });
  namespace.registerCommand("grow", {
    description: "Grow the brush",
    args: [{ name: "delta", type: "number", required: true }],
    execute: ({ delta }, ctx) => {
      brush.size += delta;
      ctx.print(`brush size ${brush.size}`);
      ctx.error("clamped");

      return () => {
        brush.size -= delta;
      };
    }
  });
  namespace.registerCommand("fail", {
    description: "Always fails",
    execute: () => {
      throw new Error("brush is busy");
    }
  });
  namespace.registerCommand("wait", {
    description: "Runs until cancelled",
    closeOnExecute: true,
    execute: (_args, ctx) => new Promise<void>((resolve) => {
      ctx.signal.addEventListener("abort", () => {
        brush.aborted = true;
        resolve();
      });
    })
  });
  namespace.registerCommand("pick", {
    description: "Pick a block",
    args: [{ name: "block", type: "string", autocomplete: () => ["grass", "stone"] }],
    execute: () => undefined
  });

  return commands;
}
