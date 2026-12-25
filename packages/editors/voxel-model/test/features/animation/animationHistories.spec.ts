// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AnimationChange } from "@jolly-pixel/asset.voxel-animation/client";
import type { VoxelModelCommand } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  ActiveHistory,
  ANIMATION_LIBRARY,
  animationScope,
  scopeOfModelChange
} from "#src/features/history/index.ts";
import {
  animationKey,
  type AnimationFocus
} from "#src/state/index.ts";
import {
  animationKeyAt,
  createAnimatedModel,
  createAnimationFixture
} from "./fixtures.ts";

// CONSTANTS
const kWalk = { setId: "walk", clipId: null };
const kWave = { setId: "walk", clipId: "wave" };
const kRun = { setId: "walk", clipId: "run" };
const kSprint = { setId: "walk", clipId: "sprint" };

function createHistoryModel(
  options: { own?: boolean; } = {}
) {
  const model = createAnimatedModel(options);
  const { document, history, historyFocus, access, tab, set } = model;
  set.addClip({ id: "run", name: "Run", length: 24000 });
  function scope(
    target: AnimationFocus | typeof ANIMATION_LIBRARY
  ) {
    return target === ANIMATION_LIBRARY ? target : animationScope(target, document.tree.animationSets);
  }

  return {
    ...model,
    active: new ActiveHistory({ history, tab, animate: historyFocus, access }),
    state: (target: Parameters<typeof scope>[0]) => history.state(scope(target)),
    undo: (target: Parameters<typeof scope>[0]) => history.undo(scope(target)),
    key: (target: { setId: string; clipId: string; }, label: string) => history.record(
      scope(target),
      label,
      () => set.writeKey(target.clipId, "Body/Arm", "position", animationKeyAt(12000, 5))
    ),
    keyedX: (clipId: string) => set.set.clip(clipId)?.keyAt("Body/Arm", "position", 12000)?.value.x
  };
}

describe("scopeOfModelChange", () => {
  test("sends bindings to their set, own set and library edits to the library, tree edits to Build", () => {
    const link = { id: "walk", kind: "voxelanimation", bindings: [] };
    const commands: VoxelModelCommand[] = [
      { action: "animation-binding-changed", id: "walk", path: "Arm", target: null },
      { action: "animation-binding-cleared", id: "own", path: "Arm" },
      { action: "animation-set-linked", link },
      { action: "animation-set-unlinked", id: "walk" },
      { action: "animation-set-linked", link: { ...link, own: true } },
      { action: "node-renamed", id: "arm", name: "Hand" }
    ];

    assert.deepEqual(
      commands.map((command) => scopeOfModelChange({ command }, { owned: { id: "own" } })),
      ["set:walk", ANIMATION_LIBRARY, ANIMATION_LIBRARY, ANIMATION_LIBRARY, null, "texture"]
    );
  });

  test("a binding change files under its set's key, apart from the link", () => {
    const { document, history } = createAnimationFixture();
    document.linkAnimationSet({ id: "walk", kind: "voxelanimation" });

    assert.equal(document.remapAnimationTrack("walk", "Body/Arm", null), true);

    assert.equal(history.state(animationKey("walk")).undoLabel, "Ignore Body/Arm");
    assert.deepEqual(
      (["texture", "material", ANIMATION_LIBRARY] as const).map((scope) => history.state(scope).undoLabel),
      [null, null, "Link animation set"]
    );
  });
});

describe("AnimationHistories", () => {
  test("files the own set's edits in the library, and a shared set's edits in the set's scope", () => {
    const { document, history, set, state, undo, animations } = createHistoryModel({ own: true });
    const walkScope = animationKey("walk");

    set.removeClip("run");
    assert.equal(history.state(walkScope).canUndo, false);
    assert.equal(state(ANIMATION_LIBRARY).undoLabel, "Delete clip Run");

    document.shareAnimationSet("walk");
    set.changeClip("wave", { name: "Hello" });
    assert.equal(history.state(walkScope).undoLabel, "Rename clip Wave");
    assert.equal(undo(ANIMATION_LIBRARY), true);
    assert.equal(state(ANIMATION_LIBRARY).undoLabel, "Delete clip Run");

    animations.unlink("walk");
    assert.equal(state(ANIMATION_LIBRARY).undoLabel, "Unlink animation set");
    assert.equal(undo(ANIMATION_LIBRARY), true);
    assert.equal(document.tree.animationSets.has("walk"), true);
  });

  test("keeps one scope per clip, own or shared, and the set's own edits in the set's scope", () => {
    for (const own of [false, true]) {
      const { set, key, state } = createHistoryModel({ own });
      set.writeKey("wave", "Body/Arm", "position", animationKeyAt(12000, 5));
      assert.equal(state(kWave).undoLabel, "Key Arm", `an unrecorded edit, own: ${own}`);
      key(kRun, "Key run");
      assert.equal(state(kWave).undoCount, 1, `own: ${own}`);
    }

    const { set, key, state, undo, keyedX } = createHistoryModel();
    key(kWave, "Key wave");
    key(kRun, "Key run");
    set.changeClip("run", { fps: 12 });
    set.changeClip("run", { name: "Sprint" });

    assert.equal(state(kWave).undoLabel, "Key wave");
    assert.equal(state(kRun).undoCount, 2);
    assert.deepEqual([state(kWalk).undoLabel, state(kWalk).undoCount], ["Rename clip Run", 2]);

    assert.equal(undo(kWave), true);
    assert.deepEqual([keyedX("wave"), keyedX("run")], [undefined, 5]);
    assert.equal(set.set.clip("run")?.timeline.rate.fps, 12);
    assert.equal(state(kWalk).undoCount, 2, "an undo in a clip files nothing in the set");
  });

  test("drops a clip's scope with the clip, and its return starts empty", () => {
    const { set, key, state, undo, keyedX } = createHistoryModel();
    key(kRun, "Key run");

    set.removeClip("run");
    assert.equal(state(kRun).canUndo, false);
    assert.equal(state(kWalk).undoLabel, "Delete clip Run");

    assert.equal(undo(kWalk), true);
    assert.equal(keyedX("run"), 5);
    assert.equal(state(kRun).canUndo, false);
  });

  test("opens a history for a clip that a reload brings back", () => {
    const { set, key, state } = createHistoryModel();
    set.addClip({ id: "sprint", name: "Sprint", length: 24000 });
    const snapshot = set.set.toJSON();
    set.removeClip("sprint");

    set.load(snapshot);
    key(kSprint, "Key sprint");

    assert.equal(state(kSprint).undoLabel, "Key sprint");
  });

  test("keeps a clip's steps and focus while the reconciler rewinds and replays its creation", () => {
    const { set, key, state, animationFocus } = createHistoryModel();
    const changes: AnimationChange[] = [];
    const unsubscribe = set.subscribe("change", (change) => changes.push(change));
    set.addClip({ id: "sprint", name: "Sprint", length: 24000 });
    unsubscribe();
    key(kSprint, "Key sprint");
    animationFocus.focusClip("walk", "sprint");

    const [added] = changes;
    set.revert([added.image]);
    set.replayPending(added.command);

    assert.equal(state(kSprint).undoLabel, "Key sprint");
    assert.deepEqual(animationFocus.focus, kSprint);
  });

  test("closing a set, or disposing, drops its scopes and its clips' scopes", () => {
    for (const close of ["unlink", "dispose"] as const) {
      const { animations, dispose, key, state } = createHistoryModel();
      key(kWave, "Key wave");
      key(kRun, "Key run");
      const scopes = [kWalk, kWave, kRun];
      assert.deepEqual(scopes.map((scope) => state(scope).canUndo), [true, true, true], close);

      if (close === "unlink") {
        animations.unlink("walk");
      }
      else {
        dispose();
      }
      assert.deepEqual(scopes.map((scope) => state(scope).canUndo), [false, false, false], close);
    }
  });
});

describe("ActiveHistory", () => {
  test("undoes in the focused clip, then the focused set, and the tab outside Animate", () => {
    const { active, animationFocus, tab, key, keyedX } = createHistoryModel();
    key(kRun, "Key run");
    tab.activate("animate");
    assert.deepEqual([active.targetName, active.state.canUndo], ["Wave", false]);

    animationFocus.focusClip("walk", "run");
    assert.equal(active.state.undoLabel, "Key run");
    assert.equal(active.undo(), true);
    assert.equal(keyedX("run"), undefined);
    assert.equal(active.redo(), true);
    assert.equal(keyedX("run"), 5);

    animationFocus.focusSet("walk");
    assert.deepEqual([active.targetName, active.state.undoLabel], ["Walk", "Add clip Run"]);
    animationFocus.focusClip("walk", "ghost");
    assert.deepEqual([active.state.canUndo, active.undo(), active.redo()], [false, false, false]);

    tab.activate("texture");
    assert.deepEqual([active.targetName, active.state.undoLabel], [null, "Add Arm"]);
  });

  test("a read-only viewer can neither undo nor redo, and is told when rights change", () => {
    const { active, access, tab, animationFocus, key, keyedX } = createHistoryModel();
    key(kRun, "Key run");
    tab.activate("animate");
    animationFocus.focusClip("walk", "run");
    let changes = 0;
    active.on("change", () => changes++);

    access.grant();
    assert.deepEqual([active.readOnly, active.undo(), changes, keyedX("run")], [true, false, 1, 5]);
    access.grant("animations");
    assert.deepEqual([active.readOnly, active.undo()], [false, true]);
    access.grant();
    assert.deepEqual([active.redo(), keyedX("run")], [false, undefined]);
  });

  test("with nothing focused, undoes in the library, which holds the own set's steps", () => {
    const { active, tab, animationFocus, set } = createHistoryModel({ own: true });
    tab.activate("animate");
    animationFocus.focusSet(null);
    set.removeClip("wave");

    assert.deepEqual([active.targetName, active.state.undoLabel], ["this model", "Delete clip Wave"]);
    assert.equal(active.undo(), true);
    assert.equal(set.set.clip("wave")?.name, "Wave");
  });

  test("tells listeners when the focused history or its clip's name changes, until disposed", () => {
    const { active, tab, animationFocus, set, key } = createHistoryModel();
    tab.activate("animate");
    animationFocus.focusClip("walk", "run");
    const changes: [string | null, number][] = [];
    active.on("change", ({ undoCount }) => changes.push([active.targetName, undoCount]));

    key(kWave, "Key wave");
    key(kRun, "Key run");
    set.changeClip("wave", { name: "Hello" });
    set.changeClip("run", { name: "Sprint" });
    assert.deepEqual(changes, [["Run", 1], ["Sprint", 1]]);

    set.removeClip("run");
    assert.equal(active.state.undoLabel, "Delete clip Sprint");
    assert.deepEqual(changes.at(-1), ["Walk", active.state.undoCount]);

    const { length } = changes;
    active.dispose();
    set.changeClip("wave", { name: "Bye" });
    assert.equal(changes.length, length);
  });

  test("a peer's key edit refuses only the clip step that wrote it, which undo skips and reports", () => {
    const { active, tab, animationFocus, set, key, state, keyedX } = createHistoryModel();
    key(kWave, "Key wave");
    key(kRun, "Key run");
    tab.activate("animate");
    animationFocus.focusClip("walk", "run");
    const skipped: (string | null)[] = [];
    active.on("skipped", ({ label }) => skipped.push(label));

    set.applyRemote({
      action: "key-set",
      clipId: "run",
      path: "Body/Arm",
      channel: "position",
      key: animationKeyAt(12000, 9)
    }, "peer");
    assert.deepEqual([kRun, kWave].map((clip) => state(clip).refused.length), [1, 0]);

    active.undo();
    assert.deepEqual([skipped, keyedX("run")], [["Key run"], 9]);
  });
});
