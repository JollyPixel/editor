// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import type { VoxelWorldContentCommand } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { TemplateDraftId } from "../../../../src/map/TemplateDraftId.ts";
import {
  granted,
  voxelRef
} from "../../../helpers/mapLayers.ts";
import {
  MAP_POSE,
  setupTemplateEditing
} from "../../../helpers/templateEditing.ts";
import {
  cell,
  readCells
} from "../../../helpers/voxels.ts";

describe("TemplateEditing.open", () => {
  test("copies the template into a draft layer, alone in view, selected and framed", () => {
    const {
      world,
      selection,
      context,
      camera,
      editing,
      findDraft,
      visibleLayers
    } = setupTemplateEditing();

    assert.equal(editing.open("house"), true);

    const draft = findDraft();
    assert.ok(draft);
    assert.equal(draft.visible, false);
    assert.deepEqual(readCells(world, draft.name), { "-1,0,0": 1, "0,0,0": 2 });
    assert.deepEqual(visibleLayers(), [draft.name]);
    assert.equal(selection.voxelLayer, draft.name);
    assert.equal(context.draft?.layerId, draft.id);
    assert.deepEqual(camera.framed.map((bounds) => bounds?.isEmpty()), [false]);
  });

  test("refuses an unknown template and a role that cannot add layers", () => {
    const readOnly = setupTemplateEditing(granted("voxels", "templates"));

    assert.equal(readOnly.editing.open("house"), false);
    assert.equal(readOnly.findDraft(), undefined);
    assert.equal(setupTemplateEditing().editing.open("unknown"), false);
  });

  test("steps back draft edits only, and leaves the map history as it was", () => {
    const { world, history, editing, findDraft, paint } = setupTemplateEditing();
    world.placeVoxel("Ground", {
      position: cell(5, 0, 0),
      blockId: 1
    });
    const mapSteps = history.state.undoCount;

    editing.open("house");
    assert.equal(history.state.undoCount, 0);
    paint(2);
    assert.equal(history.undo(), true);
    assert.equal(history.undo(), false);
    assert.equal(findDraft()?.voxelCount, 2);
    assert.equal(world.findLayer("Ground")?.voxelCount, 3);

    paint(2);
    editing.close();
    assert.equal(history.state.undoCount, mapSteps);
    editing.open("house");
    assert.equal(history.state.undoCount, 0);
  });
});

describe("TemplateEditing.apply", () => {
  test("redefines the template from the draft, under the same id, name and pivot cell", () => {
    for (const [x, pivotShift] of [[1, 0], [-2, 1]]) {
      const { editing, template, paint } = setupTemplateEditing();
      const before = template();
      assert.ok(before);
      editing.open("house");
      paint(x);

      assert.equal(editing.apply(), true);

      const after = template();
      assert.equal(after?.name, "House");
      assert.equal(after.voxelCount, 3);
      assert.deepEqual(after.size, cell(3, 1, 1));
      assert.deepEqual(after.pivot, {
        ...before.pivot,
        x: before.pivot.x + pivotShift
      });
    }
  });

  test("refuses a draft without change, and reports an empty one", () => {
    const { world, logged, editing, findDraft, template } = setupTemplateEditing();
    editing.open("house");
    const before = template();
    assert.equal(editing.apply(), false);
    assert.equal(logged.length, 0);

    world.removeVoxelBulk(findDraft()?.name ?? "", [
      { position: cell(-1, 0, 0) },
      { position: cell(0, 0, 0) }
    ]);

    assert.equal(editing.apply(), false);
    assert.equal(template(), before);
    assert.equal(logged.length, 1);
  });
});

describe("TemplateEditing.close", () => {
  test("removes an applied draft and restores the map view, selection and camera", () => {
    const {
      selection,
      context,
      camera,
      editing,
      findDraft,
      paint,
      visibleLayers
    } = setupTemplateEditing();
    editing.open("house");
    paint(2);
    editing.apply();

    assert.equal(editing.close(), true);

    assert.equal(findDraft(), undefined);
    assert.deepEqual(visibleLayers(), ["Ground"]);
    assert.equal(selection.voxelLayer, "Ground");
    assert.equal(context.draft, null);
    assert.deepEqual(camera.teleported, [MAP_POSE]);
    assert.equal(camera.focusExits, 1);
  });

  test("keeps a draft with changes not applied, and reopens it as left", () => {
    const { logged, editing, findDraft, template, paint } = setupTemplateEditing();
    editing.open("house");
    paint(2);

    editing.close();
    assert.equal(findDraft()?.voxelCount, 3);
    assert.equal(template()?.voxelCount, 2);
    assert.equal(logged.length, 1);

    editing.open("house");
    assert.equal(findDraft()?.voxelCount, 3);
  });

  test("keeps the draft for a peer still editing it", () => {
    const { editing, findDraft, selectAs } = setupTemplateEditing();
    editing.open("house");
    selectAs("bob", voxelRef(findDraft()?.name ?? "").key);

    editing.close();

    assert.notEqual(findDraft(), undefined);
  });
});

describe("TemplateEditing.discard", () => {
  test("drops the draft and leaves the template as last applied", async() => {
    const { context, editing, findDraft, template, paint } = setupTemplateEditing();
    editing.open("house");
    paint(2);

    assert.equal(await editing.discard(), true);

    assert.equal(findDraft(), undefined);
    assert.equal(template()?.voxelCount, 2);
    assert.equal(context.draft, null);
  });
});

describe("TemplateEditing with peers", () => {
  test("two peers opening one template share one draft and see each other's edits", () => {
    const peers = [setupTemplateEditing(), setupTemplateEditing()];
    const sent = peers.map(({ world }) => {
      const commands: VoxelWorldContentCommand[] = [];
      world.on("command", (command) => commands.push(command));

      return commands;
    });
    const [alice, bob] = peers;
    const [fromAlice, fromBob] = sent;

    alice.editing.open("house");
    bob.editing.open("house");
    bob.paint(2);
    for (const command of fromAlice.splice(0)) {
      bob.world.applyCommand(command);
    }
    for (const command of fromBob.splice(0)) {
      alice.world.applyCommand(command);
    }

    for (const { world } of peers) {
      const drafts = world.layers().filter(TemplateDraftId.isDraft);
      assert.deepEqual(drafts.map((draft) => draft.voxelCount), [3]);
    }
  });

  test("leaves the template once a peer discards its draft", () => {
    const { world, context, logged, editing, findDraft } = setupTemplateEditing();
    editing.open("house");

    world.removeLayer(findDraft()?.name ?? "");

    assert.equal(context.draft, null);
    assert.equal(editing.current, null);
    assert.equal(logged.length, 1);
  });
});
