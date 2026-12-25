// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { LayerMenu } from "../../../src/features/layers/LayerMenu.ts";
import type { MapCapability } from "../../../src/access/MapAccess.ts";
import type { LayerRef } from "../../../src/state/index.ts";
import {
  createLayeredWorld,
  DOOR,
  granted,
  setupLayers,
  SPAWNS,
  TRIGGERS,
  voxelRef
} from "../../helpers/mapLayers.ts";
import { choices } from "../../helpers/menus.ts";
import { fillLayer } from "../../helpers/voxels.ts";

// CONSTANTS
const kPoint = {
  x: 0,
  y: 0
};
const kFull: MapCapability[] = ["layers", "objects", "templates"];
const kPainted = voxelRef("A");
const kLocal = ["show-only", "show-all"];

function open(
  ref: LayerRef,
  capabilities = kFull,
  locked = false
) {
  const world = createLayeredWorld();
  world.removeLayer("C");
  fillLayer(world, "A", { "0,0,0": 1 });
  DOOR.update(world, { locked });
  const { layers, access } = setupLayers(world, granted(...capabilities));

  const ran: string[] = [];
  const menu = new LayerMenu({
    world,
    layers,
    templatesEditable: access.current.has("templates"),
    commands: {
      run: (_ref, command) => void ran.push(command),
      runRoot: (command) => void ran.push(command),
      mergeInto: async(_ref, target) => {
        ran.push(`merge ${target}`);
      },
      moveTo: (_ref, objectLayer) => ran.push(`move ${objectLayer}`)
    }
  });

  return {
    menu,
    session: menu.session(ref),
    ran,
    world
  };
}

describe("LayerMenu", () => {
  test("offers what each entry supports and the role may do", () => {
    const cases: [string, Parameters<typeof open>, string[]][] = [
      [
        "a painted voxel layer",
        [kPainted],
        ["frame", "duplicate", "merge:B", "save-template", ...kLocal, "delete"]
      ],
      ["an empty voxel layer", [voxelRef("B")], ["duplicate", "merge:A", ...kLocal, "delete"]],
      [
        "an object",
        [DOOR],
        ["frame", "rename", "duplicate", "move:Spawns", "lock", ...kLocal, "delete"]
      ],
      [
        "a locked object",
        [DOOR, kFull, true],
        ["frame", "rename", "duplicate", "move:Spawns", "unlock", ...kLocal, "delete"]
      ],
      ["an object layer", [TRIGGERS], ["frame", "add-object", ...kLocal, "delete"]],
      ["an empty object layer", [SPAWNS], ["add-object", ...kLocal, "delete"]],
      ["a voxel layer without its grant", [kPainted, ["objects"]], ["frame", ...kLocal]],
      ["an object layer without objects", [TRIGGERS, ["layers"]], ["frame", ...kLocal, "delete"]]
    ];

    for (const [title, options, expected] of cases) {
      assert.deepEqual(choices(open(...options).session.items), expected, title);
    }
  });

  test("routes merge and move choices to their targets", async() => {
    const voxel = open(kPainted);
    const object = open(DOOR);

    await voxel.session.run("merge:B", kPoint);
    await voxel.session.run("save-template", kPoint);
    await object.session.run("move:Spawns", kPoint);
    await object.session.run("merge:B", kPoint);

    assert.deepEqual(voxel.ran, ["merge B", "save-template"]);
    assert.deepEqual(object.ran, ["move Spawns"]);
  });

  test("runs nothing once another peer removed the row", async() => {
    const { session, ran, world } = open(kPainted);
    world.removeLayer("A");

    await session.run("delete", kPoint);

    assert.deepEqual(ran, []);
  });

  test("adds a layer from the empty area only with the layers grant", async() => {
    assert.deepEqual(
      choices(open(kPainted).menu.rootSession().items),
      ["add-layer", "show-all"]
    );

    const { menu, ran } = open(kPainted, ["objects"]);
    await menu.rootSession().run("add-layer", kPoint);
    await menu.rootSession().run("show-all", kPoint);
    assert.deepEqual(ran, ["show-all"]);
  });
});
