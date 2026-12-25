// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { TreeDropWhere } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  animationKeyAt,
  createSetSource,
  menuStates
} from "./fixtures.ts";
import { createPanelHarness } from "./panelHarness.ts";

function reparent(
  movedId: string,
  targetId: string,
  where: TreeDropWhere
) {
  return new CustomEvent("jolly-reparent", {
    detail: { movedIds: [movedId], targetId, where }
  });
}

describe("AnimatePanelController clip rows", () => {
  test("copies a clip of the model to a shared set, keys included, and keeps the original", async() => {
    const { controller, animations, source, addClips, rowAction, pick, ownLabels } = createPanelHarness();
    animations.link("shared");
    await addClips(null, "Wave");
    animations.ownSet()?.document.writeKey(
      controller.state.clip?.clip.id ?? "",
      "Body",
      "position",
      animationKeyAt(0, 1)
    );

    await rowAction("Wave", "Copy to…");
    await pick("Humanoid");

    const [copy] = source.document("shared").set.clips();
    assert.deepEqual([ownLabels(), copy.name, [...copy.trackPaths()]], [["Wave"], "Wave", ["Body"]]);
    assert.equal(controller.state.clip?.clip.id, copy.id);
  });

  test("copying a set clip into the model asks for a free name on a clash", async() => {
    const harness = createPanelHarness();
    const { animations, names, calls, addClips, rowAction, pick, ownLabels, sharedLabels } = harness;
    animations.link("shared");
    await addClips("shared", "Walk");
    await addClips(null, "Walk");

    names.push(null);
    await rowAction("Walk", "Copy to…", "shared");
    await pick("This model");
    assert.deepEqual(ownLabels(), ["Walk"], "the dialog was dismissed");
    await pick("This model");

    assert.equal(calls.prompts.at(-1)?.heading, "Copy \"Walk\" to this model");
    assert.equal(calls.prompts.at(-1)?.defaultName, "Walk 2");
    assert.deepEqual([ownLabels(), sharedLabels()], [["Walk", "Walk 2"], ["Walk"]]);
  });

  test("duplicates a clip next to it as a free \"Copy\" name", async() => {
    const { addClips, rowAction, ownLabels } = createPanelHarness();
    await addClips(null, "Walk", "Run");

    await rowAction("Walk", "Duplicate");
    await rowAction("Walk", "Duplicate");
    await rowAction("Run", "Duplicate");

    assert.deepEqual(ownLabels(), ["Walk", "Walk Copy 2", "Walk Copy", "Run", "Run Copy"]);
  });

  test("a dropped clip reorders its own set, and never lands in another set", async() => {
    const { controller, animations, addClips, row, ownLabels } = createPanelHarness(createSetSource([
      { id: "shared", kind: "voxelanimation", name: "Humanoid" },
      { id: "props", kind: "voxelanimation", name: "Props" }
    ]));
    animations.link("shared");
    animations.link("props");
    await addClips("shared", "Spin", "Jump");
    await addClips("props", "Roll");
    await addClips(null, "Walk", "Run");

    controller.handleReparent("own", reparent(row("Run").id, row("Walk").id, "above"));
    assert.deepEqual(ownLabels(), ["Run", "Walk"]);
    controller.handleReparent("own", reparent(row("Run").id, row("Walk").id, "below"));
    assert.deepEqual(ownLabels(), ["Walk", "Run"]);

    for (const [target, where, accepted] of [
      ["Jump", "below", true],
      ["Jump", "inside", false],
      ["Props", "inside", false],
      ["Roll", "above", false]
    ] as const) {
      const { detail } = reparent(row("Spin").id, row(target).id, where);
      assert.equal(controller.acceptDrop("shared")(detail), accepted, `${where} ${target}`);
    }
  });

  test("a clip of a read-only set can be copied, but not renamed, moved or deleted", async() => {
    const { controller, animations, source, addClips, row } = createPanelHarness();
    animations.link("shared");
    await addClips("shared", "Walk", "Run");

    source.room("shared").changeRights("read");

    const { id, renamable } = row("Walk");
    assert.deepEqual(
      menuStates(controller.rowMenu(id)),
      [["Rename", false], ["Duplicate", false], ["Copy to…", true], ["Delete", false]]
    );
    assert.equal(renamable, false);
    assert.equal(controller.acceptDrop("shared")(reparent(row("Run").id, id, "above").detail), false);
    controller.renameFocused("Sprint");
    await controller.deleteFocused();
    assert.equal(row("Run").id, controller.state.selectedId);
  });

  test("Copy is disabled with nowhere to put the clip", async() => {
    const { controller, addClips, row } = createPanelHarness();
    await addClips(null, "Idle");

    assert.deepEqual(
      menuStates(controller.rowMenu(row("Idle").id)),
      [["Rename", true], ["Duplicate", true], ["Copy to…", false], ["Delete", true]]
    );
  });
});
