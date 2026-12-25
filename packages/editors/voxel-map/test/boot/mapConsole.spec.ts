// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  CommandConsole,
  type RegisteredVariable
} from "@jolly-pixel/console";
import { Preferences } from "@jolly-pixel/preferences";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";
import { VoxelDocument } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { mapConsole } from "../../src/boot/mapConsole.ts";
import {
  BRUSH_MAX_SIZE,
  EditorState
} from "../../src/state/index.ts";
import { granted } from "../helpers/mapLayers.ts";
import {
  cell,
  fillLayer
} from "../helpers/voxels.ts";

// CONSTANTS
const kChordKeys = "abcdefghijklmnopqrstuvwxyz";

class ConsoleSession {
  readonly storage = new MemoryStorageAdapter();
  readonly preferences = new Preferences();
  readonly world = new VoxelDocument().world;
  access = granted("layers");
  commands!: CommandConsole;
  state!: EditorState;
  handle!: ReturnType<typeof mapConsole>;

  constructor() {
    fillLayer(this.world, "Ground", { "0,0,0": 1, "16,0,0": 1 });
    this.boot();
  }

  boot(): void {
    this.commands = new CommandConsole();
    this.state = new EditorState({
      storage: this.storage,
      preferences: this.preferences
    });
    this.handle = mapConsole(this.commands, {
      access: this.access,
      editorMap: { world: this.world },
      state: this.state
    });
  }

  async run(
    line: string
  ): Promise<string> {
    const printed = await this.commands.submit(line);

    return printed.map((entry) => `${entry.kind}: ${entry.text}`).join("\n");
  }

  variables(): RegisteredVariable[] {
    return [...this.commands.registry.namespaces()].flatMap(
      (namespace) => [...namespace.variables()]
    );
  }
}

async function change(
  { def, address }: RegisteredVariable,
  index: number
): Promise<unknown> {
  switch (def.type) {
    case "boolean":
      await def.set(!def.get());
      break;
    case "number":
      await def.set(def.get() + 3);
      break;
    case "enum": {
      const current = def.get();
      const next = def.enumValues.find((value) => value !== current);
      assert.ok(next !== undefined, `${address} has a single value`);
      await def.set(next);
      break;
    }
    case "string[]":
      await def.set([`Mod+Shift+Alt+${kChordKeys[index % kChordKeys.length]}`]);
      break;
    default:
      assert.fail(`${address}: no test value for "${def.type}"`);
  }

  return def.get();
}

describe("mapConsole", () => {
  test("every variable keeps its value after a reload", async() => {
    const session = new ConsoleSession();
    const written = new Map<string, unknown>();
    for (const [index, variable] of session.variables().entries()) {
      const initial = variable.def.get();
      const value = await change(variable, index);
      assert.notDeepEqual(value, initial, `${variable.address} did not change`);
      written.set(variable.address, value);
    }

    session.boot();

    assert.ok(written.size > 0);
    for (const { address, def } of session.variables()) {
      assert.deepEqual(def.get(), written.get(address), `${address} was not kept`);
    }
  });

  test("writes the editor state and prints the value it holds", async() => {
    const session = new ConsoleSession();
    const { brush, view, uvSync, textureTabs, mapKeyBindings, pixelArtKeyBindings } = session.state;
    const cases: [string, string, () => unknown, unknown][] = [
      ["brush.size 3", "3", () => brush.size, 3],
      ["brush.size 999", `${BRUSH_MAX_SIZE}`, () => brush.size, BRUSH_MAX_SIZE],
      ["brush.mode replace", "replace", () => brush.mode, "replace"],
      ["brush.pattern circle", "circle", () => brush.pattern, "circle"],
      ["brush.flipY on", "true", () => brush.flipY, true],
      ["brush.ghost yes", "true", () => brush.ghost, true],
      ["brush.rotationMode", "auto", () => brush.rotationMode, "auto"],
      ["brush.rotationMode 270", "270", () => brush.rotationMode, 3],
      ["brush.skyRadius 8", "8", () => brush.skyRadius, 8],
      ["view.grid off", "false", () => view.settings.grid, false],
      ["view.inspector wireframe", "wireframe", () => view.settings.inspector, "wireframe"],
      ["view.chunkBounds on", "true", () => view.settings.chunkBounds, true],
      ["texture.uvSync live", "live", () => uvSync.value, "live"],
      ["texture.tabs line", "line", () => textureTabs.value, "line"],
      [
        "keybinds.view.grid Digit1",
        "Digit1",
        () => mapKeyBindings.chordsBoundTo("view.grid"),
        ["Digit1"]
      ],
      ["keybinds.edit.redo", "Mod+y Mod+Shift+z", () => null, null],
      [
        "pixelart.keybinds.undo \"Mod+u\"",
        "Mod+u",
        () => pixelArtKeyBindings.chordsBoundTo("undo"),
        ["Mod+u"]
      ]
    ];

    for (const [line, printed, read, value] of cases) {
      assert.equal(await session.run(line), `info: ${printed}`, line);
      assert.deepEqual(read(), value, line);
    }
  });

  test("refuses an unknown value or a conflicting shortcut, keeping the one before", async() => {
    const session = new ConsoleSession();
    const { state } = session;

    assert.match(await session.run("brush.pattern star"), /^error: /);
    assert.match(await session.run("texture.uvSync realtime"), /^error: /);
    assert.match(
      await session.run("keybinds.brush.mode g"),
      /^error: .*bound to both "brush\.mode" and "brush\.ghost"/
    );

    assert.equal(state.brush.pattern, "square");
    assert.equal(state.uvSync.value, "commit");
    assert.deepEqual(state.mapKeyBindings.chordsBoundTo("brush.mode"), ["r"]);
  });

  test("resets one shortcut, or every one", async() => {
    const session = new ConsoleSession();
    const { state, preferences } = session;
    await session.run("keybinds.tool.brush p");
    await session.run("keybinds.tool.select n");

    assert.equal(await session.run("/keybinds.reset tool.brush"), "info: tool.brush restored to b");
    assert.deepEqual(state.mapKeyBindings.chordsBoundTo("tool.select"), ["n"]);

    await session.run("/keybinds.reset");
    assert.deepEqual(preferences.overrides("voxel-map-keybindings"), {});
  });

  test("unregisters every namespace", () => {
    const { commands, handle } = new ConsoleSession();

    handle.unregister();

    assert.deepEqual([...commands.registry.namespaces()], []);
  });
});

describe("map.rechunk", () => {
  test("shows, changes and reverts the chunk size", async() => {
    const session = new ConsoleSession();

    for (const [line, printed, chunkSize] of [
      ["/map.rechunk", "chunk size 16, 2 chunks", 16],
      ["/map.rechunk 16", "chunk size 16, 2 chunks", 16],
      ["/revert", "Nothing to revert", 16],
      ["/map.rechunk 32", "chunk size 16, 2 chunks → chunk size 32, 1 chunk", 32]
    ] as const) {
      assert.equal(await session.run(line), `info: ${printed}`);
      assert.equal(session.world.chunkSize, chunkSize, line);
    }

    await session.run("/revert");
    assert.equal(session.world.chunkSize, 16);
    assert.equal(session.world.voxelAt(cell(16, 0, 0))?.blockId, 1);
  });

  test("refuses an unlisted size, one the map does not fit in, and a role without layers", async() => {
    const session = new ConsoleSession();
    session.world.placeVoxel("Ground", {
      position: cell(0, 4096, 0),
      blockId: 1
    });

    assert.match(await session.run("/map.rechunk 20"), /^error: /);
    assert.equal(
      await session.run("/map.rechunk 8"),
      "error: The map is too large for a chunk size of 8"
    );

    session.access = granted();
    session.boot();
    assert.equal(
      await session.run("/map.rechunk 32"),
      "error: You cannot change the layers of this map"
    );
    assert.equal(session.world.chunkSize, 16);
  });
});
