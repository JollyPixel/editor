// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { HierarchyRows } from "#src/features/hierarchy/HierarchyRows.ts";
import {
  MAP_ASSET,
  SPAWN
} from "../helpers/levels.ts";
import {
  createHierarchy,
  itemIds,
  MAP_ROW,
  SPAWN_ROW
} from "../helpers/hierarchy/hierarchyController.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";

// CONSTANTS
const kCameraRow = HierarchyRows.componentRowId("camera");
const kLightRow = HierarchyRows.componentRowId("light");

describe("HierarchyController rows", () => {
  test("focuses a component row with its owner as the actor selection, and reveals it", () => {
    const { selection, hierarchy, select } = createHierarchy();
    assert.deepEqual(hierarchy.expanded, []);

    select([MAP_ROW]);
    assert.deepEqual(
      [selection.ids, selection.focused, hierarchy.selected, hierarchy.expanded],
      [["island"], { ownerId: "island", componentId: "map" }, [MAP_ROW], ["island"]]
    );

    select([MAP_ROW, "island"]);
    assert.deepEqual([selection.ids, selection.focused], [["island"], null]);
  });

  test("focuses the clicked component of a range that spans several components", () => {
    const { document, selection, select } = createHierarchy();
    document.addComponent("island", { id: "camera", type: "Camera" });
    document.addComponent("island", { id: "light", type: "Light" });
    select([MAP_ROW]);

    select([MAP_ROW, kCameraRow, kLightRow]);

    assert.strictEqual(selection.focused?.componentId, "light");
  });

  test("asks the view to show the rows selected elsewhere, such as in the viewport", () => {
    const { selection, calls } = createHierarchy();

    selection.select(["island"]);

    assert.deepEqual(calls, [["show", "island"]]);
  });

  test("reorders a component dropped beside a sibling", () => {
    const { document, hierarchy } = createHierarchy();
    document.addComponent("island", { id: "camera", type: "Camera" });

    hierarchy.handleReparent(new CustomEvent("jolly-reparent", {
      detail: { movedIds: [kCameraRow], targetId: MAP_ROW, where: "above" }
    }));

    assert.deepEqual(document.tree.actor("island")?.components.map(({ id }) => id), ["camera", "map"]);
  });

  test("expands every branch and collapses them all back from the tree menu", async() => {
    const { document, hierarchy, runTree } = createHierarchy();
    document.addActor({ name: "Coin", parentId: "island", anchor: SPAWN });

    for (const [action, expanded] of [
      ["collapse-all", []],
      ["expand-all", ["island", MAP_ROW, SPAWN_ROW]],
      ["collapse-all", []]
    ] as const) {
      await runTree(action);
      assert.deepEqual(new Set(hierarchy.expanded), new Set(expanded), action);
    }
  });

  test("expands the owner of a picked anchor and reveals its row", () => {
    const { anchorPicks, hierarchy, calls } = createHierarchy();
    hierarchy.handleToggleExpand(new CustomEvent("jolly-toggle-expand", {
      detail: { id: "island", expanded: false }
    }));

    anchorPicks.emit("pick", { ownerId: "island", anchor: SPAWN });

    assert.ok(hierarchy.expanded.includes("island"));
    assert.deepEqual(calls, [["reveal", SPAWN_ROW]]);
  });

  test("badges the rows a peer selects", () => {
    const { hierarchy, presence } = createHierarchy();
    const peer = { clientId: "p", displayName: "Peer", color: "#ff0000" };

    presence.selections = new PeerMarks([[peer, "island"]]);

    assert.deepEqual(hierarchy.nodes[0].badges, [{ color: "#ff0000", title: "Peer" }]);
  });

  test("renames a component row when the catalog renames its asset", () => {
    const { hierarchy, renameAsset } = createHierarchy();
    function detail() {
      return hierarchy.nodes[0].children?.[0].detail;
    }
    assert.strictEqual(detail(), "Overworld");

    renameAsset("Dungeon");

    assert.strictEqual(detail(), "Dungeon");
  });
});

describe("HierarchyController menus", () => {
  test("offers only actors away from an actor row, and components only on one", async() => {
    const { document, hierarchy, menuIds, run } = createHierarchy();

    for (const ids of [itemIds(hierarchy.addMenu().items), menuIds(null), menuIds(SPAWN_ROW)]) {
      assert.deepEqual(ids.slice(0, 2), ["add-actor", "add-instance"]);
    }
    assert.deepEqual(menuIds("island").slice(0, 2), ["group:add-child", "group:add-component"]);

    await run("island", "add-actor");

    const [, child] = document.tree.actors();
    assert.deepEqual([child.name, child.parentId, child.components], ["Actor", "island", []]);

    await run(SPAWN_ROW, "add-actor");
    const anchored = [...document.tree.actors()].at(-1);
    assert.deepEqual([anchored?.parentId, anchored?.anchor], ["island", SPAWN]);
  });

  test("starts renaming the actor, folder or scene instance it adds", async() => {
    const { calls, run } = createHierarchy();

    for (const action of ["add-actor", "add-folder", "add-instance"]) {
      await run(null, action);
    }

    assert.deepEqual(
      calls.filter((call) => Array.isArray(call) && call[0] === "rename"),
      [["rename", "Actor"], ["rename", "Folder"], ["rename", "Overworld"]]
    );
  });

  test("removes a component from its row menu and adds one from the actor row menu", async() => {
    const { document, selection, menuIds, run } = createHierarchy();
    function components() {
      return document.tree.actor("island")?.components ?? [];
    }

    assert.deepEqual(menuIds(MAP_ROW), ["duplicate", "copy", "paste", "-", "delete"]);
    assert.strictEqual(selection.focused?.componentId, "map");
    await run(MAP_ROW, "delete");
    assert.deepEqual(components(), []);

    await run("island", "add-component:Camera");
    assert.deepEqual(components().map(({ type }) => type), ["Camera"]);
    assert.strictEqual(selection.focused?.componentId, components()[0].id);
  });

  test("shows an anchor in the asset that publishes it, at the anchor's key", async() => {
    const { menuItem, opened, run } = createHierarchy();
    const show = menuItem(SPAWN_ROW, "show-in-asset");
    assert.deepEqual([show?.label, show?.disabled], ["Show in Overworld", false]);

    await run(SPAWN_ROW, "show-in-asset");

    assert.deepEqual(opened, [[MAP_ASSET, SPAWN.key]]);
  });

  test("disables showing a lost anchor, and offers nothing without a shell or an anchor asset", () => {
    const gone = { component: "map", key: "object:gone" };
    const { document, menuItem } = createHierarchy();
    document.addActor({ name: "Coin", parentId: "island", anchor: gone });
    const goneRow = HierarchyRows.anchorRowId({ ownerId: "island", anchor: gone });
    assert.strictEqual(menuItem(goneRow, "show-in-asset")?.disabled, true);

    for (const options of [{ shell: false }, { components: createSceneComponents() }]) {
      assert.strictEqual(
        createHierarchy(options).menuItem(SPAWN_ROW, "show-in-asset"),
        undefined,
        Object.keys(options)[0]
      );
    }
  });
});

describe("HierarchyController locks", () => {
  function levelHierarchy() {
    const scene = createHierarchy();
    scene.document.addFolder({ id: "level", name: "Level" });
    scene.document.addActor({ id: "ground", name: "Ground", parentId: "level" });

    return scene;
  }

  test("locks a row from its toggle, marks the rows under it and refuses to drag either", () => {
    const { document, hierarchy } = levelHierarchy();

    hierarchy.handleToggleLock(new CustomEvent("jolly-toggle-lock", {
      detail: { id: "level", locked: true }
    }));

    const [island, level] = hierarchy.nodes;
    assert.deepEqual(
      [island.locked, level.locked, level.children?.map(({ locked }) => locked)],
      [false, true, ["inherited"]]
    );
    assert.deepEqual(["level", "ground"].map((id) => document.tree.holdsLock(id)), [true, false]);
    for (const [movedIds, targetId, where, accepted] of [
      [["level"], "island", "inside", false],
      [["ground"], "island", "inside", false],
      [["island", "ground"], "level", "above", false],
      [["island"], "level", "inside", true]
    ] as const) {
      assert.equal(
        hierarchy.acceptDrop({ movedIds: [...movedIds], targetId, where }),
        accepted,
        `${movedIds} ${where} ${targetId}`
      );
    }
  });

  test("offers Lock, then Unlock only on the row that holds the lock", async() => {
    const { access, document, menuItem, run } = levelHierarchy();
    function lockItem(
      id: string
    ) {
      const item = menuItem(id, "lock", "unlock");

      return [item?.id, item?.disabled];
    }

    assert.deepEqual(lockItem("level"), ["lock", false]);
    await run("level", "lock");
    assert.equal(document.tree.holdsLock("level"), true);
    assert.deepEqual([lockItem("ground"), lockItem("level")], [["lock", true], ["unlock", false]]);

    await run("level", "unlock");
    assert.equal(document.tree.isLocked("ground"), false);

    access.withhold("hierarchy");
    assert.deepEqual(lockItem("level"), ["lock", true]);
  });
});

describe("HierarchyController templates", () => {
  test("creates a template from an actor row, adds into it once opened and leaves it with Done", async() => {
    const { document, isolation, hierarchy, calls, menuIds, run } = createHierarchy();
    await run("island", "create-template");
    const [instance] = document.tree.actors();
    const [template] = document.tree.templates();
    assert.deepEqual(instance.template, { id: template.id });
    assert.deepEqual(
      menuIds(instance.id).filter((id) => /template|instances|unpack/.test(id) && !id.startsWith("group:")),
      ["open-template", "select-instances", "unpack"]
    );

    await run(instance.id, "open-template");
    assert.strictEqual(hierarchy.isolatedTemplate, "Map");
    await run(null, "add-actor");
    assert.deepEqual(
      document.tree.subtree(template.id).map(({ name, parentId }) => [name, parentId]),
      [["Map", null], ["Actor", template.id]]
    );

    hierarchy.leaveTemplate();
    assert.deepEqual([hierarchy.isolatedTemplate, isolation.templateId], [null, null]);
    assert.strictEqual(calls.filter((call) => call === "pane").length, 1);
  });

  test("places a template from the Add menu, selects its instances and shares it", async() => {
    const { document, selection, run } = createHierarchy();
    document.addTemplate({ id: "crate", name: "Crate" });

    await run(null, "place-template:crate");
    await run(null, "place-template:crate");

    const placed = [...document.tree.actors()].at(-1);
    assert.ok(placed);
    assert.deepEqual([placed.name, placed.parentId, placed.template], ["Crate", null, { id: "crate" }]);

    await run(placed.id, "select-instances");
    assert.strictEqual(selection.ids.length, 2);
    for (const [action, exported] of [["share-template", true], ["unshare-template", false]] as const) {
      await run("crate", action);
      assert.strictEqual(document.tree.template("crate")?.exported ?? false, exported, action);
    }
  });
});
