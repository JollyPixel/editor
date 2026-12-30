// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetType } from "@jolly-pixel/asset";
import { TEXTURE_ASSET } from "@jolly-pixel/asset-server";
import { FONT_ASSET } from "@jolly-pixel/asset.font/client";
import type {
  SceneAssetSource,
  SceneComponentKind,
  SceneComponentPackage
} from "@jolly-pixel/asset.scene/contract";
import type { MenuEntry } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { DescribedComponent } from "#src/components/SceneComponents.ts";
import { addComponentEntries } from "#src/features/hierarchy/addComponentEntries.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";

// CONSTANTS
const kNoteKind: SceneComponentKind = {
  definition: {
    type: "Note",
    parse: () => {
      return {};
    },
    create: () => null
  },
  label: "Note",
  category: "logic",
  form: () => []
};
const kMapKind: SceneComponentKind = {
  ...kNoteKind,
  definition: {
    ...kNoteKind.definition,
    type: "Map",
    assets: { map: new AssetType<unknown>("map") }
  },
  label: "Map",
  category: "3d",
  icon: "actor-map"
};
const kMapSource: SceneAssetSource = {
  descriptor: {
    kind: "map",
    label: "Map",
    extension: ".map.json",
    icon: { svg: "<path d=\"M0 0h24v24H0z\" />" }
  },
  documentKinds: [],
  open: () => {
    throw new Error("not opened");
  }
};
const kMaps: SceneComponentPackage = {
  components: [kMapKind],
  assets: [kMapSource]
};
const kShaders: SceneComponentPackage = {
  components: [],
  assets: [{ ...kMapSource, descriptor: { ...kMapSource.descriptor, kind: "shader" } }]
};

type MenuLabel = string | [label: string, items: MenuLabel[]];

function menuLabels(
  entries: readonly MenuEntry<string>[]
): MenuLabel[] {
  return entries.map((entry) => {
    if (entry === "separator") {
      return "-";
    }

    return entry.items === undefined ? entry.label : [entry.label, menuLabels(entry.items)];
  });
}

describe("SceneComponents", () => {
  test("files the Add component entries into category folders and inlines a lone kind", () => {
    const components = createSceneComponents(["maps", kMaps], ["notes", { components: [kNoteKind] }]);

    assert.deepEqual(
      menuLabels(addComponentEntries(components)),
      ["Camera", "Light", ["3D", ["Mesh", "Text…", "Map…"]], "Rigid body", ["Logic", ["Points", "Note"]]]
    );
    assert.deepEqual(components.descriptors, [FONT_ASSET, TEXTURE_ASSET, kMapSource.descriptor]);
  });

  test("shows a component's own icon, else the icon of its asset kind", () => {
    const { icon: _icon, ...iconlessMap } = kMapKind;
    const components = createSceneComponents(["maps", kMaps]);
    const iconless = createSceneComponents(["maps", { ...kMaps, components: [iconlessMap] }]);

    assert.deepEqual(
      [components.icon("Map"), components.icon("Text"), iconless.icon("Map")],
      ["actor-map", "kind:font", "kind:map"]
    );
  });

  test("offers an optional asset slot, once a package opens its kind, without asking for it", () => {
    const components = createSceneComponents(["shaders", kShaders]);

    assert.deepEqual(Object.keys(components.assetSlots("Mesh")), ["shader"]);
    assert.deepEqual(components.requiredAssetSlots("Mesh"), {});
    assert.strictEqual(components.icon("Mesh"), "actor-mesh");
    assert.deepEqual(createSceneComponents().assetSlots("Mesh"), {});
  });

  test("clears the undeclared slots of a component when its optional slot changes", () => {
    const components = createSceneComponents(["shaders", kShaders]);
    const mesh = {
      type: "Mesh",
      assets: {
        shader: { kind: "shader", id: "wave" },
        "texture:map": { kind: "texture", id: "bricks" },
        "texture:mask": null
      }
    };
    const texture = { kind: "texture", id: "stone" };

    assert.deepEqual(components.assetChange(mesh, "shader", null), {
      shader: null,
      "texture:map": null
    });
    assert.deepEqual(components.assetChange(mesh, "texture:map", texture), { "texture:map": texture });
  });

  test("refuses a component type or asset kind declared by two packages", () => {
    for (const [copy, message] of [
      [{ components: [{ ...kMapKind }] }, /Component type "Map" is declared by both "maps" and "copy"/],
      [{ components: [], assets: [kMapSource] }, /Asset kind "map" is declared by both "maps" and "copy"/]
    ] as const) {
      assert.throws(() => createSceneComponents(["maps", kMaps], ["copy", copy]), message);
    }
  });

  test("lists the signals a component's kind sends, and none for a kind without any", () => {
    const components = createSceneComponents();
    const resolver = { resolve: () => null };
    const [body, light] = ["RigidBody", "Light"].map(
      (type) => components.signals({ type, data: {}, assets: {} }, resolver)
    );

    assert.deepEqual(body?.signals.map(({ key }) => key), ["contactStarted", "contactEnded"]);
    assert.deepEqual(light, { signals: [], methods: [] });
  });

  test("names the kinds an actor lacks for a component, and stays silent on a class no kind builds", () => {
    const components = createSceneComponents(["notes", {
      components: [{
        ...kNoteKind,
        requires: () => ["RigidBody", "Health", "CameraComponent"]
      }]
    }]);
    const resolver = { resolve: () => null };
    const note = { type: "Note", data: {}, assets: {} };
    function missing(
      ...types: string[]
    ): string[] {
      return components
        .missingRequirements(note, types, resolver)
        .map(({ label }) => label);
    }

    assert.deepEqual(missing("Note", "Unknown"), ["Rigid body", "Camera"]);
    assert.deepEqual(missing("Note", "Camera"), ["Rigid body"]);
    assert.deepEqual(missing("Note", "Camera", "RigidBody"), []);
    assert.deepEqual(
      components.missingRequirements({ ...note, type: "Light" }, [], resolver),
      []
    );
  });

  test("places the actor origin on a corner when any of its kinds grows from it", () => {
    const components = createSceneComponents(["maps", {
      components: [{ ...kMapKind, origin: "corner" }]
    }]);

    assert.strictEqual(components.actorOrigin(["Mesh", "Map"]), "corner");
    assert.strictEqual(components.actorOrigin(["Mesh", "Unknown"]), "center");
  });

  test("summarizes a component from its kind's describe, else its first named asset, else its type", () => {
    const components = createSceneComponents(["maps", {
      components: [
        kMapKind,
        {
          ...kMapKind,
          definition: { ...kMapKind.definition, type: "NamedMap" },
          describe: (_data, assets) => {
            return { label: assets.map ?? "Unnamed map" };
          }
        }
      ]
    }]);
    const overworld = { map: { id: "overworld", kind: "map" } };
    const box = { shape: { type: "box" } };
    const cases: [string, DescribedComponent["data"], DescribedComponent["assets"], string, string?][] = [
      ["Camera", {}, {}, "Perspective camera"],
      ["Camera", { projectionMode: "orthographic" }, {}, "Orthographic camera"],
      ["Light", { kind: "spot" }, {}, "Spot light"],
      ["Mesh", { geometry: { kind: "torus" } }, {}, "Torus mesh"],
      [
        "Text",
        { text: "  Press start to play the game\nagain" },
        {},
        "Text",
        "\"Press start to play the…\""
      ],
      ["Text", { text: "" }, {}, "Text"],
      ["RigidBody", { kind: "fixed", colliders: [box] }, {}, "Fixed body", "Box"],
      ["RigidBody", { colliders: [box, box] }, {}, "Dynamic body", "2 colliders"],
      ["Map", {}, overworld, "Map", "Overworld"],
      ["Map", {}, { map: null }, "Map"],
      ["NamedMap", {}, overworld, "Overworld"],
      ["NamedMap", {}, {}, "Unnamed map"],
      ["Unknown", {}, {}, "Unknown"]
    ];

    for (const [type, data, assets, label, detail] of cases) {
      assert.deepEqual(
        components.summary({ type, data, assets }, { name: () => "Overworld" }),
        detail === undefined ? { label } : { label, detail },
        `${type} ${JSON.stringify(data)}`
      );
    }
  });
});
