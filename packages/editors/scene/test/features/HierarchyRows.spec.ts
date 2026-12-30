// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  FOLDER_ICON,
  HierarchyRows,
  PREFAB_ICON,
  TEMPLATE_ICON
} from "#src/features/hierarchy/HierarchyRows.ts";
import {
  component,
  houseLevel,
  lampLevel
} from "../helpers/levels.ts";
import { readRows } from "../helpers/hierarchy/hierarchyRows.ts";
import {
  createProbeBinding,
  SCRIPTED_COMPONENTS
} from "../helpers/probeComponents.ts";
import { TestSceneAccess } from "../helpers/sceneAccess.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";

// CONSTANTS
const { componentRowId } = HierarchyRows;

function houseRows(
  access = new TestSceneAccess()
): HierarchyRows {
  const { level, scenes } = houseLevel();
  level.addActor({ id: "crate", name: "Crate" });
  const { binding } = createProbeBinding(level, { scenes });

  return readRows(level.tree, { live: binding, access });
}

describe("HierarchyRows", () => {
  test("lists an actor's components ahead of its child actors and badges peer selections on actors", () => {
    const document = new SceneDocument();
    document.addFolder({ id: "props", name: "Props" });
    document.addActor({ id: "rig", name: "Rig", parentId: "props", visible: false });
    document.addActor({
      id: "lamp",
      name: "Lamp",
      parentId: "rig",
      components: [component("light", "Light"), component("gone", "Unknown")]
    });
    document.addActor({ id: "bulb", name: "Bulb", parentId: "lamp" });
    const peer = { clientId: "p", displayName: "Peer", color: "#ff0000" };

    const rows = readRows(document.tree, { marks: new PeerMarks([[peer, "lamp"]]) });

    const [folder] = rows.roots;
    assert.deepEqual([folder.label, folder.icon, folder.visible], ["Props", FOLDER_ICON, true]);
    const [rig] = folder.children ?? [];
    assert.deepEqual([rig.id, rig.icon, rig.visible], ["rig", "actor-empty", false]);
    const [lamp] = rig.children ?? [];
    assert.deepEqual([lamp.label, lamp.icon], ["Lamp", "actor-empty"]);
    assert.deepEqual(lamp.badges, [{ color: "#ff0000", title: "Peer" }]);
    assert.deepEqual(
      lamp.children?.map(({ id, label, icon, renamable }) => [id, label, icon, renamable]),
      [
        [componentRowId("light"), "Directional light", "actor-light", false],
        [componentRowId("gone"), "Unknown", "actor-empty", false],
        ["bulb", "Bulb", "actor-empty", true]
      ]
    );
    assert.ok(lamp.children?.[1].warning);
    assert.deepEqual(rows.row(componentRowId("light")), {
      kind: "component",
      focus: { ownerId: "lamp", componentId: "light" },
      inner: false
    });
  });

  test("numbers the components of one actor that share a summary", () => {
    const document = new SceneDocument();
    const box = { colliders: [{ shape: { type: "box" } }] };
    const point = { kind: "point" };
    document.addActor({
      name: "Crate",
      components: [
        component("body-a", "RigidBody", box),
        component("light-a", "Light", point),
        component("body-b", "RigidBody", box),
        component("light-b", "Light", point),
        component("spot", "Light", { kind: "spot" })
      ]
    });
    document.addActor({ name: "Lamp", components: [component("light-c", "Light", point)] });

    const { roots } = readRows(document.tree);

    assert.deepEqual(
      roots.map(({ children }) => children?.map(({ label, detail }) => [label, detail])),
      [
        [
          ["Dynamic body", "Box #1"],
          ["Point light", "#1"],
          ["Dynamic body", "Box #2"],
          ["Point light", "#2"],
          ["Spot light", undefined]
        ],
        [["Point light", undefined]]
      ]
    );
  });

  test("warns on a component whose asset is gone or of another kind than its slot, and on its actor", () => {
    const document = new SceneDocument();
    function text(
      id: string,
      font: string,
      kind = "font"
    ) {
      return component(id, "Text", {}, { font: { id: font, kind } });
    }
    document.addActor({
      name: "Sign",
      components: [text("kept", "serif"), text("deleted", "gone"), text("swapped", "serif", "texture")]
    });
    document.addActor({ name: "Banner", components: [text("lost", "gone")] });
    document.addActor({
      name: "Plaque",
      components: [text("serif", "serif"), component("unknown", "Unknown")]
    });

    const { roots } = readRows(document.tree, {
      loadable: { canLoad: ({ id }) => id.value === "serif" }
    });

    const missing = "Its \"font\" asset is gone or of another kind. " +
      "Pick another one in the inspector; the game skips this component.";
    assert.deepEqual(roots[0].children?.map(({ warning }) => warning), [undefined, missing, missing]);
    assert.deepEqual(roots.map(({ warning }) => warning), [
      "2 components have assets that are gone; the game skips them.",
      "A component's asset is gone; the game skips it.",
      undefined
    ]);
  });

  test("warns on a component with a problem and on its actor, after a missing asset", () => {
    const document = new SceneDocument();
    function scripted(
      id: string,
      scriptId = "Hero"
    ) {
      return component(id, "Scripted", {}, { script: { id: scriptId, kind: "script" } });
    }
    document.addActor({ name: "One", components: [scripted("a")] });
    document.addActor({ name: "Two", components: [scripted("b"), scripted("c")] });
    document.addActor({ name: "Gone", components: [scripted("d", "gone"), scripted("e")] });

    const { roots } = readRows(document.tree, {
      components: createSceneComponents(SCRIPTED_COMPONENTS),
      assets: { resolve: ({ id }) => (id === "gone" ? null : id as any) },
      loadable: { canLoad: ({ id }) => id.value !== "gone" }
    });

    assert.deepEqual(roots.map(({ warning }) => warning), [
      "Scripted: No behavior picked.",
      "2 components have a problem.",
      "A component's asset is gone; the game skips it."
    ]);
    assert.strictEqual(roots[0].children?.[0].warning, "No behavior picked.");
    assert.match(roots[2].children?.[0].warning ?? "", /asset is gone/);
  });

  test("lists the expanded actors under their instance and refuses a drop into or out of them", () => {
    const rows = houseRows();

    const [house] = rows.roots;
    assert.strictEqual(house.icon, PREFAB_ICON);
    assert.deepEqual(
      house.children?.map(({ id, label, icon, renamable }) => [id, label, icon, renamable]),
      [
        ["home/door", "Door", "actor-empty", true],
        ["home/room", "Room", PREFAB_ICON, true]
      ]
    );
    assert.deepEqual(house.children?.[1].children?.map(({ id }) => id), ["home/room/lamp"]);
    assert.deepEqual(["home/room/lamp", "home"].map((id) => rows.row(id)?.inner), [true, false]);
    assert.deepEqual([...rows.ancestorIds("home/room/lamp")], ["home/room", "home"]);
    for (const [movedId, targetId, where, accepted] of [
      ["crate", "home", "inside", false],
      ["crate", "home", "above", true],
      ["crate", "home/door", "above", false],
      ["home/door", "crate", "inside", false]
    ] as const) {
      assert.strictEqual(
        rows.accepts({ movedIds: [movedId], targetId, where }),
        accepted,
        `${movedId} ${where} ${targetId}`
      );
    }
  });

  test("lets an actor be renamed only with the capability its rename writes", () => {
    for (const [withheld, renamable] of [
      ["instances", [true, false]],
      ["hierarchy", [false, true]]
    ] as const) {
      const access = new TestSceneAccess();
      access.withhold(withheld);

      const [house] = houseRows(access).roots;

      assert.deepEqual([house.renamable, house.children?.[0].renamable], renamable, withheld);
    }
  });

  test("hides templates from the scene and shows an instance's template content as inner rows", () => {
    const { tree } = lampLevel();
    const { binding: live } = createProbeBinding(lampLevel());

    const { roots } = readRows(tree, { live });

    assert.deepEqual(roots.map(({ id, icon }) => [id, icon]), [["lamp-1", TEMPLATE_ICON]]);
    assert.deepEqual(roots[0].children?.map(({ id, label }) => [id, label]), [
      [componentRowId("lamp-1/glow"), "Patched"],
      ["lamp-1/bulb", "Bulb"]
    ]);
  });

  test("shows only the edited template's own rows while it is isolated", () => {
    const { roots } = readRows(lampLevel().tree, { scope: "lamp" });

    assert.deepEqual(roots.map(({ id }) => id), ["lamp"]);
    assert.deepEqual(roots[0].children?.map(({ id }) => id), [componentRowId("glow"), "bulb"]);
  });

  test("warns on an instance whose template is gone", () => {
    const document = lampLevel();
    document.addActor({ name: "Orphan", template: { id: "gone" } });

    const { roots } = readRows(document.tree, {
      templates: { status: ({ id }) => (id === "gone" ? "missing" : "found") }
    });

    assert.deepEqual(roots.map(({ warning }) => warning === undefined), [true, false]);
  });
});
