// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createHierarchy,
  itemIds
} from "../helpers/hierarchy/hierarchyController.ts";

// CONSTANTS
const kPoint = { x: 0, y: 0 };

describe("HierarchyController templates", () => {
  test("creates a template from an actor row and offers the instance's template actions", async() => {
    const { document, mapId, hierarchy } = createHierarchy();

    await hierarchy.openMenu(mapId).run("create-template", kPoint);

    const [instance] = document.tree.actors();
    assert.notStrictEqual(instance.template, undefined);
    assert.deepEqual(
      itemIds(hierarchy.openMenu(instance.id).items).filter((id) => [
        "open-template",
        "select-instances",
        "unpack",
        "create-template"
      ].includes(id)),
      ["open-template", "select-instances", "unpack"]
    );
  });

  test("adds into the template being edited and leaves it with Done", async() => {
    const { document, editing, mapId, hierarchy } = createHierarchy();
    await hierarchy.openMenu(mapId).run("create-template", kPoint);
    const [template] = document.tree.templates();

    const [firstActor] = document.tree.actors();
    assert.ok(firstActor);
    await hierarchy.openMenu(firstActor.id).run("open-template", kPoint);
    assert.strictEqual(hierarchy.isolatedTemplate, "Map");

    await hierarchy.addMenu().run("add-actor", kPoint);
    const added = [...document.tree.actors()].find(({ name }) => name === "Actor");
    assert.ok(added);
    assert.strictEqual(added.parentId, template.id);

    hierarchy.leaveTemplate();
    assert.strictEqual(hierarchy.isolatedTemplate, null);
    assert.strictEqual(editing.isolation.templateId, null);
  });

  test("brings its pane forward when a template opens, not when it closes", async() => {
    const { document, editing, mapId, hierarchy, pane } = createHierarchy();
    await hierarchy.openMenu(mapId).run("create-template", kPoint);
    const [template] = document.tree.templates();

    editing.isolation.enter(template.id);
    hierarchy.leaveTemplate();

    assert.strictEqual(pane.shows, 1);
  });

  test("places an instance of a template from the Add menu", async() => {
    const { document, hierarchy } = createHierarchy();
    const templateId = document.addTemplate({ name: "Crate" });
    assert.ok(templateId !== null);

    await hierarchy.addMenu().run(`place-template:${templateId}`, kPoint);

    const placed = [...document.tree.actors()].find(({ template }) => template?.id === templateId);
    assert.ok(placed);
    assert.deepEqual([placed.name, placed.parentId], ["Crate", null]);
  });
});
