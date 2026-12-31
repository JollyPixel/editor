// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { GROUND_MATERIAL } from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  MaterialPalette,
  type TextureConflict
} from "#src/features/materials/model/MaterialPalette.ts";
import {
  groupMaterialFiles,
  parseTextureName
} from "#src/features/materials/model/textureNames.ts";
import { MaterialSelection } from "#src/state/MaterialSelection.ts";
import {
  editingSetup,
  texture
} from "../helpers/editing.ts";

interface PaletteOptions {
  existing?: string[];
  conflict?: TextureConflict | null;
  creatable?: boolean;
  picked?: string | null;
}

function paletteSetup(
  { existing = [], conflict = "keep", creatable = true, picked = null }: PaletteOptions = {}
) {
  const editing = editingSetup([], (document) => document.load({ chunks: [{ x: 0, z: 0 }] }));
  const { document, history } = editing;
  const selection = new MaterialSelection(document);
  const records = new Map(
    existing.map((path) => [path, { ...texture(path), path }])
  );
  const imported: string[] = [];
  const replaced: string[] = [];
  const asked: string[][] = [];
  const palette = new MaterialPalette({
    document,
    selection,
    history,
    importFolder: "world/textures",
    catalog: {
      records: () => records.values(),
      record: (id) => records.get(id),
      create: (path, _content, options) => {
        imported.push(path);
        const id = records.has(path) ? `${path} (1)` : path;
        records.set(id, { id, kind: options?.kind ?? "binary", path: id });

        return Promise.resolve(id);
      },
      replace: (id) => {
        replaced.push(id);

        return Promise.resolve({ replaced: true });
      },
      can: () => creatable
    },
    pickTexture: () => Promise.resolve(picked === null ? null : texture(picked)),
    askConflict: (paths) => {
      asked.push([...paths]);

      return Promise.resolve(conflict);
    }
  });

  return {
    ...editing,
    selection,
    palette,
    imported,
    replaced,
    asked,
    names: () => document.materials.materials().map(({ name }) => name),
    ground: () => {
      const { cliff, textureSize } = document.materials;

      return { ...document.materials.material(GROUND_MATERIAL.id), cliff, textureSize };
    }
  };
}

function file(
  name: string
) {
  return { name, bytes: new Uint8Array([1]) };
}

describe("texture names", () => {
  test("the map is the last word, whatever the separator and case, unless it is the only one", () => {
    for (const [path, base, map] of [
      ["textures/Rock_Albedo.png", "Rock", "albedo"],
      ["rock-normal.jpg", "rock", "normal"],
      ["rock nrm.webp", "rock", "normal"],
      ["Rock_BaseColor.png", "Rock", "albedo"],
      ["rock_ARM.png", "rock", "orm"],
      ["rock.disp.png", "rock", "height"],
      ["mossy_rock_height.png", "mossy rock", "height"],
      ["grass.png", "grass", null],
      ["normal.png", "normal", null]
    ]) {
      assert.deepEqual(parseTextureName(path ?? ""), { base, map }, `${path}`);
    }
  });

  test("files of one material form one group, the first of a map wins, and no map word means colour", () => {
    const files = [
      "rock_albedo.png",
      "Rock_Normal.png",
      "grass.png",
      "rock_height.png",
      "rock_color.png",
      "_.png"
    ].map(file);
    const [albedo, normal, grass, height, , blank] = files;

    assert.deepEqual(groupMaterialFiles(files), [
      { name: "Rock", maps: { albedo, normal, height } },
      { name: "Grass", maps: { albedo: grass } },
      { name: "Material", maps: { albedo: blank } }
    ]);
  });
});

describe("MaterialPalette", () => {
  test("a closed picker, or a role that cannot create assets, adds and imports nothing", async() => {
    const { palette, imported, asked, names, undoCount } = paletteSetup({ creatable: false });

    assert.equal(await palette.addFromPicker(), null);
    assert.equal(await palette.pickMap(GROUND_MATERIAL.id, "orm"), false);
    assert.deepEqual(await palette.addFromFiles([file("rock.png")]), []);
    assert.equal(await palette.dropMap(GROUND_MATERIAL.id, "albedo", file("sand.png")), false);
    assert.deepEqual([imported, asked, names(), undoCount()], [[], [], ["Ground"], 0]);
  });

  test("a picked texture brings its siblings from its folder, and the new material is selected", async() => {
    const { document, palette, selection } = paletteSetup({
      existing: [
        "rocks/sand_normal.png",
        "rocks/rock_albedo.png",
        "rocks/rock_normal.png",
        "rocks/rock_height.png",
        "other/rock_orm.png"
      ],
      picked: "rocks/rock_albedo.png"
    });

    const id = await palette.addFromPicker();

    assert.ok(id !== null);
    const material = document.materials.material(id);
    assert.deepEqual(
      [material?.name, material?.albedo?.id, material?.normal?.id, material?.height?.id, material?.orm],
      ["Rock", "rocks/rock_albedo.png", "rocks/rock_normal.png", "rocks/rock_height.png", null]
    );
    assert.equal(selection.selected, id);
  });

  test("dropped images are imported beside the terrain, one material and undo step per name", async() => {
    const { palette, imported, names, undo, undoCount } = paletteSetup();
    await palette.addFromFiles(["rock_albedo.png", "grass.png", "rock_normal.png"].map(file));

    assert.deepEqual(imported, [
      "world/textures/rock_albedo.png",
      "world/textures/rock_normal.png",
      "world/textures/grass.png"
    ]);
    assert.deepEqual(names(), ["Ground", "Rock", "Grass"]);
    assert.equal(undoCount(), 2);
    undo();
    assert.deepEqual(names(), ["Ground", "Rock"]);
  });

  test("re-dropped images ask once, then replace in place, keep both, or import nothing", async() => {
    const existing = ["world/textures/rock_albedo.png", "world/textures/rock_normal.png"];
    const grass = "world/textures/grass.png";
    const cases = [
      { conflict: "replace", replaced: existing, imported: [grass], names: ["Rock", "Grass"] },
      { conflict: "keep", replaced: [], imported: [...existing, grass], names: ["Rock", "Rock", "Grass"] },
      { conflict: null, replaced: [], imported: [], names: ["Rock"] }
    ] as const;
    for (const { conflict, ...expected } of cases) {
      const setup = paletteSetup({ existing, conflict });
      const { document, palette, selection, replaced, imported, names } = setup;
      const rock = document.addMaterial({
        name: "Rock",
        albedo: texture(existing[0]),
        normal: texture(existing[1])
      });
      const selectedBefore = selection.selected;

      const added = await palette.addFromFiles(["rock_albedo.png", "rock_normal.png", "grass.png"].map(file));

      const message = String(conflict);
      assert.deepEqual(setup.asked, [existing], message);
      assert.deepEqual({ replaced, imported, names: names().slice(1) }, expected, message);
      assert.equal(added[0] === rock, conflict === "replace", message);
      assert.equal(added.length, conflict === null ? 0 : 2, message);
      assert.equal(selection.selected, added.at(-1) ?? selectedBefore, message);
    }
  });

  test("a re-dropped map replaces the texture a material already uses, without an undo step", async() => {
    const existing = ["world/textures/ground_height.png"];
    const { palette, replaced, undoCount } = paletteSetup({
      existing,
      conflict: "replace",
      picked: existing[0]
    });
    await palette.pickMap(GROUND_MATERIAL.id, "height");

    assert.equal(await palette.dropMap(GROUND_MATERIAL.id, "height", file("ground_height.png")), true);
    assert.deepEqual(replaced, existing);
    assert.equal(undoCount(), 1);
  });

  test("each edit of a material is one undo step, and a blank name is refused", async() => {
    const { palette, ground, undo, undoCount } = paletteSetup({ picked: "rock_orm.png" });
    const { id } = GROUND_MATERIAL;
    assert.equal(await palette.dropMap(id, "height", file("ground_height.png")), true);
    assert.equal(palette.rename(id, "   "), false);
    const before = ground();
    assert.equal(before.height?.id, "world/textures/ground_height.png");

    const cliff = { material: id, angle: 35 };
    const edits: [edit: () => boolean | Promise<boolean>, changes: object][] = [
      [() => palette.rename(id, " Dirt "), { name: "Dirt" }],
      [() => palette.scale(id, 9), { tiling: 9 }],
      [() => palette.technique(id, "stochastic", true), { stochastic: true }],
      [() => palette.pickMap(id, "orm"), { orm: texture("rock_orm.png") }],
      [() => palette.clearMap(id, "height"), { height: null }],
      [() => palette.changeCliff(cliff), { cliff }],
      [() => palette.changeTextureSize(512), { textureSize: 512 }]
    ];
    for (const [edit, changes] of edits) {
      assert.equal(await edit(), true);
      assert.deepEqual(ground(), { ...before, ...changes });
      assert.equal(undoCount(), 2);
      undo();
      assert.deepEqual(ground(), before);
    }
  });

  test("removing the selected material selects the first one left, or none", async() => {
    const { document, palette, selection } = paletteSetup();
    const [rock] = await palette.addFromFiles([file("rock.png")]);
    assert.equal(selection.selected, rock);
    selection.select("gone");
    assert.equal(selection.selected, rock);

    palette.remove(rock);
    assert.equal(selection.selected, GROUND_MATERIAL.id);
    palette.remove(GROUND_MATERIAL.id);
    assert.equal(selection.selected, null);
    assert.equal(document.materials.size, 0);

    selection.dispose();
    document.addMaterial();
    assert.equal(selection.selected, null);
  });
});
