// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ANIMATION_LIBRARY } from "#src/features/history/index.ts";
import { animationKey } from "#src/state/index.ts";
import { BOB } from "../../fixtures/peers.ts";
import {
  MENU_POINT,
  createSetSource,
  menuStates
} from "./fixtures.ts";
import { createPanelHarness } from "./panelHarness.ts";

function createSharedClip() {
  const harness = createPanelHarness();
  harness.animations.link("shared");
  const document = harness.source.document("shared");
  document.addClip({ id: "wave", name: "Wave" });
  harness.animationFocus.focusClip("shared", "wave");

  return { ...harness, sharedSet: document };
}

describe("AnimatePanelController", () => {
  test("badges a clip row with the peers who have it open", () => {
    const { controller, presence, row } = createSharedClip();
    const clip = animationKey("shared", "wave");

    presence.animateCursors = [{ peer: BOB, cursor: { clip, tick: 0, keys: [] } }];
    const { state } = controller;
    assert.deepEqual(row("Wave").badges, [{ color: "#ff0000", title: "Bob" }]);
    presence.animateCursors = [{ peer: BOB, cursor: { clip, tick: 6000, keys: [] } }];
    assert.equal(controller.state, state, "a moving playhead leaves the rows alone");
    presence.animateCursors = [];
    assert.deepEqual(row("Wave").badges, []);
  });

  test("falls back to the set and names the peer who deleted the open clip, until the focus moves", () => {
    const { controller, animationFocus, presence, sharedSet } = createSharedClip();
    sharedSet.addClip({ id: "other", name: "Other" });
    sharedSet.applyRemote({ action: "clip-removed", id: "other" }, "bob");
    assert.deepEqual(animationFocus.focus, { setId: "shared", clipId: "wave" });

    sharedSet.applyRemote({ action: "clip-removed", id: "wave" }, "bob");
    assert.deepEqual(animationFocus.focus, { setId: "shared", clipId: null });
    assert.equal(controller.state.notice, "A peer deleted the clip you had open.");
    presence.peers = [BOB];
    assert.equal(controller.state.notice, "Bob deleted the clip you had open.");
    const id = animationKey("shared");
    controller.handleSelect(new CustomEvent("jolly-select", { detail: { selected: [id], id } }));
    assert.equal(controller.state.notice, null, "picking the set it fell back to clears the notice");

    sharedSet.addClip({ id: "again", name: "Again" });
    animationFocus.focusClip("shared", "again");
    sharedSet.applyRemote({ action: "clip-removed", id: "again" }, "bob");
    animationFocus.focusSet(null);
    animationFocus.focusSet("shared");
    assert.equal(controller.state.notice, null, "coming back to the set does not bring the notice back");
  });

  test("a new clip goes to the model's own set, or to the shared set picked from the menu", async() => {
    const {
      controller, actions, animations, animationFocus, calls, names, pick, sectionAction,
      ownLabels, sharedLabels
    } = createPanelHarness();
    actions.newSharedClip(MENU_POINT);
    await assert.rejects(pick("In Humanoid"), /no "In Humanoid"/);
    await sectionAction("shared", "Link set…");
    await pick("Humanoid");
    assert.equal(controller.state.set?.id, "shared");

    names.push("Idle");
    await sectionAction("own", "New Clip…");
    assert.equal(controller.state.set?.id, animations.ownSet()?.id);
    assert.equal(controller.state.clip?.clip.name, "Idle");
    assert.deepEqual([ownLabels(), sharedLabels(), controller.state.canShare], [["Idle"], [], true]);

    actions.newSharedClip(MENU_POINT);
    await pick("In Humanoid");
    assert.equal(calls.prompts.at(-1)?.heading, "New Clip in Humanoid");
    assert.deepEqual([ownLabels(), sharedLabels()], [["Idle"], ["Clip 1"]]);
    assert.equal(controller.state.sharedSets[0].children?.[0].detail, "1.0s");
    assert.deepEqual(animationFocus.focus, { setId: "shared", clipId: controller.state.clip?.clip.id });
  });

  test("selects a clip row, and opens or closes a set's row", () => {
    const { controller, animationFocus, row } = createSharedClip();
    const clip = row("Wave").id;
    const id = row("Humanoid").id;
    animationFocus.focusSet(null);

    controller.handleSelect(new CustomEvent("jolly-select", { detail: { selected: [clip], id: clip } }));
    assert.deepEqual(animationFocus.focus, { setId: "shared", clipId: "wave" });
    for (const expanded of [true, false]) {
      controller.handleToggleExpand(new CustomEvent("jolly-toggle-expand", { detail: { id, expanded } }));
      assert.equal(controller.state.expanded.includes(id), expanded);
    }
  });

  test("refuses a clip name its target already has, ignoring case and spaces", async() => {
    const { controller, calls, addClips, rowAction, row, ownLabels } = createPanelHarness();
    await addClips(null, "Walk", "Run");
    const [, { defaultName, validate }] = calls.prompts;
    const taken = "A clip named \"walk\" already exists in this model";
    assert.equal(defaultName, "Clip 1");
    assert.deepEqual([validate?.(" walk "), validate?.("Jump")], [taken, null]);

    const { id } = row("Run");
    assert.equal(controller.validateRename({ id, name: "walk" }), taken);
    assert.equal(controller.validateRename({ id, name: "RUN" }), null);
    controller.renameFocused("walk");
    assert.equal(controller.state.error, taken);
    controller.renameFocused(" Sprint ");
    assert.equal(controller.state.error, null);
    assert.deepEqual(ownLabels(), ["Walk", "Sprint"]);

    controller.handleRename(new CustomEvent("jolly-rename", { detail: { id, name: "Jump" } }));
    assert.deepEqual(ownLabels(), ["Walk", "Jump"]);
    await rowAction("Jump", "Rename");
    assert.deepEqual(calls.renames, [id]);
  });

  test("deleting a clip asks first, warns when models share it, and keeps the model's own set", async() => {
    const { controller, animations, dialogs, calls, addClips, rowAction, ownLabels } = createPanelHarness();
    animations.link("shared");
    await addClips("shared", "Wave");
    await addClips(null, "Idle");

    dialogs.confirmDelete = false;
    await controller.deleteFocused();
    assert.deepEqual(ownLabels(), ["Idle"]);
    dialogs.confirmDelete = true;
    await controller.deleteFocused();
    await rowAction("Wave", "Delete");

    const context = { heading: "Delete Clip", hasChildren: false };
    assert.deepEqual(calls.deletes, [
      context,
      context,
      { ...context, message: "\"Wave\" is deleted for the 3 models using \"Humanoid\"." }
    ]);
    assert.deepEqual([controller.state.clip, controller.state.canShare], [null, false]);
    assert.equal(animations.ownSet()?.document.set.size, 0);
  });

  test("a shared set's menus rename, export, import and unlink it", async() => {
    const {
      controller, animations, names, calls, addClips, rowAction, sectionAction, source
    } = createSharedClip();

    names.push(null, "Humans");
    await rowAction("Humanoid", "Rename…");
    assert.equal(source.records()[0].name, "Humanoid");
    await rowAction("Humanoid", "Rename…");
    assert.equal(source.records()[0].name, "Humans");
    source.notify();
    await rowAction("Humans", "Export…");
    await sectionAction("shared", "Import set…");
    assert.deepEqual(calls.archives, ["export shared", "import voxelanimation"]);

    await addClips(null, "Idle");
    await rowAction("Humans", "Unlink from this model");
    assert.deepEqual(animations.sets().map(({ own }) => own), [true]);
    assert.equal(controller.state.clip?.clip.name, "Idle", "another set's clip stays open");
  });

  test("shares the own clips as a named set, unless dismissed", async() => {
    const { controller, actions, names, calls, addClips, sectionAction, ownLabels } = createPanelHarness();
    await actions.shareOwnSet();
    assert.deepEqual(calls.prompts, [], "there is nothing to share");
    await addClips(null, "Idle");

    names.push(null, "Run");
    await sectionAction("own", "Share as set…");
    assert.deepEqual(ownLabels(), ["Idle"]);
    await sectionAction("own", "Share as set…");

    const { sharedSets, canShare } = controller.state;
    assert.deepEqual(ownLabels(), []);
    assert.deepEqual(sharedSets.map(({ label, children }) => [label, children?.length]), [["Run", 1]]);
    assert.equal(canShare, false);
  });

  test("changes clip settings in the clip's history, keeping the duration when the fps changes", async() => {
    const { controller, history, addClips } = createPanelHarness();
    await addClips(null, "Idle");
    const { clip } = controller.state;
    assert.ok(clip);
    const scope = animationKey(clip.setId, clip.clip.id);
    const setSteps = history.state(ANIMATION_LIBRARY).undoCount;

    controller.changeClip({ loop: !clip.clip.loop });
    assert.equal(history.state(scope).undoCount, 1);
    assert.equal(history.state(ANIMATION_LIBRARY).undoCount, setSteps);
    assert.equal(history.undo(scope), true);
    assert.equal(controller.state.clip?.clip.loop, clip.clip.loop);

    controller.changeFrames(48);
    controller.changeFrames(0);
    controller.changeFrames(1.5);
    assert.equal(controller.state.clip?.frames, 48);
    controller.changeClip({ fps: 12 });
    assert.equal(controller.state.clip?.frames, 24);
  });

  test("greys out what the role cannot do", async() => {
    const { controller, access, addClips, source, row } = createSharedClip();
    await addClips(null, "Idle");
    const { id } = row("Humanoid");
    const own = animationKey("shared", "wave");

    source.rights = { create: false, rename: false };
    source.notify();
    assert.deepEqual(
      menuStates(controller.sectionMenu("shared")),
      [["New set…", false], ["Link set…", true], ["Import set…", true]]
    );
    assert.deepEqual(
      menuStates(controller.rowMenu(id)),
      [["New Clip…", true], ["Rename…", false], ["Export…", true], ["Unlink from this model", true]]
    );
    assert.deepEqual(
      menuStates(controller.sectionMenu("own")),
      [["New Clip…", true], ["Share as set…", false]]
    );

    access.grant("hierarchy");
    for (const menu of [controller.sectionMenu("own"), controller.rowMenu(id), controller.rowMenu(own)]) {
      assert.ok(menu.items.length > 0 && menuStates(menu).every(([, enabled]) => !enabled));
    }
    controller.changeFrames(5);
    assert.notEqual(controller.state.clip?.frames, 5);
    assert.deepEqual(controller.rowMenu("missing").items, []);
  });

  test("creates a set from the given name, and reports a failed action until one succeeds", async() => {
    const { controller, archives, names, source, addClips, sectionAction, rowAction } = createPanelHarness(
      createSetSource([])
    );
    source.failure = new Error("disk full");
    names.push("Run");
    await sectionAction("shared", "New set…");
    assert.equal(controller.state.error, "Could not create \"Run\": disk full");
    await addClips(null, "Idle");
    assert.equal(controller.state.error, "Could not add \"Idle\": disk full");

    source.failure = null;
    names.push(null, "Run");
    await sectionAction("shared", "New set…");
    assert.deepEqual(source.records(), [], "the dialog was dismissed");
    await sectionAction("shared", "New set…");
    assert.deepEqual([controller.state.set?.name, controller.state.error], ["Run", null]);

    archives.downloadAsset = () => Promise.reject(new Error("offline"));
    await rowAction("Run", "Export…");
    assert.equal(controller.state.error, "Could not export \"Run\": offline");
  });
});
