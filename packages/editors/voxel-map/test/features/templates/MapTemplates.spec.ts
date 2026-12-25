// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { VoxelTemplate } from "@jolly-pixel/voxel.renderer";
import type { LogContent } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { MAP_CAPABILITY_TABLE } from "../../../src/access/MapAccess.ts";
import { TemplateDraft } from "../../../src/features/templates/editing/TemplateDraft.ts";
import { MapTemplates } from "../../../src/features/templates/MapTemplates.ts";
import { createEditorMap } from "../../helpers/editorMap.ts";
import { mapAccess } from "../../helpers/mapAccess.ts";
import {
  granted,
  layerNames
} from "../../helpers/mapLayers.ts";
import { createWorld } from "../../helpers/voxels.ts";

function setup(
  access = mapAccess()
) {
  const world = createWorld({
    Draft: { "0,0,0": 1, "1,0,0": 2 },
    Ground: {}
  });
  const dialogs: string[] = [];
  const answers = {
    name: (): string | null => "Wall",
    confirmed: true
  };
  const logged: LogContent[] = [];
  const templates = new MapTemplates({
    world,
    editorMap: createEditorMap(world),
    confirm: ({ message }) => {
      dialogs.push(message);

      return Promise.resolve(answers.confirmed);
    },
    prompt: ({ defaultValue = "" }) => {
      dialogs.push(defaultValue);

      return Promise.resolve(answers.name());
    },
    access,
    log: {
      push: (content) => `${logged.push(content)}`
    }
  });

  return {
    world,
    templates,
    access,
    answers,
    dialogs,
    logged,
    saved: () => Array.from(
      world.templates,
      ({ name, voxelCount }) => `${name} ${voxelCount}`
    ),
    saveDraft: () => {
      const id = templates.saveLayer("Draft");
      assert.ok(id !== null);

      return id;
    },
    saveSnapshot: () => {
      const layer = world.findLayer("Draft");
      assert.ok(layer);

      return templates.saveSnapshot(VoxelTemplate.fromLayer(layer, {
        id: "selection",
        name: "Selection"
      }), "Draft selection");
    }
  };
}

describe("MapTemplates", () => {
  test("captures a layer under its name and selects the template, unless it is empty", () => {
    const { templates, logged, saved, saveDraft } = setup();

    const id = saveDraft();
    assert.equal(templates.store.selected, id);
    assert.deepEqual(saved(), ["Draft 2"]);

    assert.equal(templates.saveLayer("Ground"), null);
    assert.deepEqual(saved(), ["Draft 2"]);
    assert.deepEqual(logged, ["Ground has no voxels to save as a template"]);
  });

  test("saves a snapshot under the prompted name and selects it", async() => {
    const { templates, dialogs, saved, saveSnapshot } = setup();

    const id = await saveSnapshot();

    assert.notEqual(id, null);
    assert.equal(templates.store.selected, id);
    assert.deepEqual(dialogs, ["Draft selection"]);
    assert.deepEqual(saved(), ["Wall 2"]);
  });

  test("saves no snapshot when the prompt is cancelled or template access is lost meanwhile", async() => {
    const { access, answers, saved, saveSnapshot } = setup();

    answers.name = () => null;
    assert.equal(await saveSnapshot(), null);

    answers.name = () => {
      access.current = MAP_CAPABILITY_TABLE.none;

      return "Wall";
    };
    assert.equal(await saveSnapshot(), null);
    assert.deepEqual(saved(), []);
  });

  test("trims a new name and refuses a blank one", () => {
    const { templates, saved, saveDraft } = setup();
    const id = saveDraft();

    assert.equal(templates.rename(id, "  "), false);
    assert.equal(templates.rename(id, " Wall "), true);
    assert.deepEqual(saved(), ["Wall 2"]);
  });

  test("removes a known template and its draft once confirmed", async() => {
    const { world, templates, answers, dialogs, saveDraft } = setup();
    const id = saveDraft();
    const template = world.templates.get(id);
    assert.ok(template);
    TemplateDraft.open(world, template);

    assert.equal(await templates.remove("missing"), false);
    assert.deepEqual(dialogs, []);
    answers.confirmed = false;
    assert.equal(await templates.remove(id), false);
    assert.equal(world.templates.size, 1);

    answers.confirmed = true;
    assert.equal(await templates.remove(id), true);
    assert.equal(world.templates.size, 0);
    assert.deepEqual(layerNames(world), ["Ground", "Draft"]);
  });

  test("refuses every write to a role that cannot write templates", async() => {
    const { world, templates, dialogs, saved, saveSnapshot } = setup(granted());
    const id = world.templates.createFromLayer("Draft", { name: "Draft" })?.id ?? "";

    assert.equal(templates.editable, false);
    assert.equal(templates.saveLayer("Draft"), null);
    assert.equal(await saveSnapshot(), null);
    assert.equal(templates.rename(id, "Wall"), false);
    assert.equal(await templates.remove(id), false);
    assert.deepEqual(dialogs, []);
    assert.deepEqual(saved(), ["Draft 2"]);
  });

  test("drops the selection of a template removed from the world, until disposed", () => {
    const { world, templates, saveDraft } = setup();
    const [first, second, third] = [saveDraft(), saveDraft(), saveDraft()];
    templates.store.selected = second;
    const changes: Array<string | null> = [];
    templates.store.subscribe("selectionChange", (id) => changes.push(id));

    world.templates.remove(first);
    assert.equal(templates.store.selected, second);
    world.templates.remove(second);
    assert.equal(templates.store.selected, null);

    templates.store.selected = third;
    templates.store.selected = third;
    assert.deepEqual(changes, [null, third]);

    templates.dispose();
    world.templates.remove(third);
    assert.equal(templates.store.selected, third);
  });
});
