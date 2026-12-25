// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TimelineController } from "#src/features/animation/timeline/TimelineController.ts";
import { KeyInspectorController } from "#src/features/animation/keys/KeyInspectorController.ts";
import { animationKey } from "#src/state/index.ts";
import { createHost } from "../../fixtures/host.ts";
import { BOB } from "../../fixtures/peers.ts";
import {
  MENU_POINT,
  animationKeyAt,
  createAnimatedModel,
  menuStates,
  runMenuItem
} from "./fixtures.ts";

// CONSTANTS
const kFirst = { path: "Body/Arm", tick: 0 };
const kLast = { path: "Body/Arm", tick: 24000 };

function createTimeline() {
  const model = createAnimatedModel();
  const calls = {
    renders: 0,
    playheads: [] as (number | null)[]
  };
  const timeline = new TimelineController({
    ...createHost(),
    requestUpdate: () => {
      calls.renders++;
    }
  }, {
    showPlayhead: (fraction) => calls.playheads.push(fraction)
  });
  timeline.attach(model);
  const inspector = new KeyInspectorController(createHost());
  inspector.attach(model);

  return {
    ...model,
    calls,
    timeline,
    inspector,
    keys: model.keyEditor,
    view() {
      assert.ok(timeline.view);

      return timeline.view;
    },
    selected: () => [...timeline.view?.selectedKeys ?? []],
    ticks: () => model.armKeys().map(({ tick }) => tick),
    interpolations: () => model.armKeys().map(({ interpolation }) => interpolation),
    playhead: () => model.animationSession.playback.tick
  };
}

describe("KeyEditor through the timeline", () => {
  test("without animation rights edits no key and keeps only Copy in the key menu", () => {
    const { access, timeline, inspector, keys, ticks, interpolations } = createTimeline();
    keys.select(kFirst, false);
    keys.copy();

    access.grant("hierarchy");
    keys.move(2);
    keys.remove();
    keys.paste();
    keys.applyInterpolation("step");

    assert.deepEqual([ticks(), interpolations()], [[0, 24000], ["linear", "linear"]]);
    assert.deepEqual(
      menuStates(timeline.keyMenu()),
      [["Interpolation", false], ["Copy", true], ["Delete", false]]
    );
    assert.equal(inspector.state?.editable, false);
  });

  test("moves selected keys by frames, held inside the clip, and keeps them selected", () => {
    const { keys, ticks, selected } = createTimeline();
    keys.select(kFirst, false);
    keys.move(3);
    assert.deepEqual([ticks(), selected()], [[3000, 24000], ["3000:Body/Arm"]]);

    keys.select(kLast, true);
    keys.move(5);
    assert.deepEqual(ticks(), [3000, 24000]);
  });

  test("deletes, copies and pastes selected keys at the playhead's frame", () => {
    const { keys, history, clipScope, animationSession, ticks, selected } = createTimeline();
    keys.paste();
    keys.select(kLast, false);
    keys.copy();
    animationSession.seek(6100);
    keys.paste();
    assert.deepEqual([ticks(), selected()], [[0, 6000, 24000], ["6000:Body/Arm"]]);

    animationSession.seek(24000);
    keys.paste();
    assert.deepEqual(selected(), ["24000:Body/Arm"], "a key pastes up to the clip's end");
    keys.select({ path: "Body/Arm", tick: 6000 }, false);
    keys.select(kFirst, true);
    keys.remove();
    assert.deepEqual([ticks(), selected()], [[24000], []]);
    history.undo(clipScope);
    assert.deepEqual(ticks(), [0, 6000, 24000], "the delete of two keys undoes as one step");
  });

  test("clicking a selected key keeps the selection; additive clicks toggle; a lone pick seeks", () => {
    const { keys, animationFocus, selected, playhead } = createTimeline();
    keys.select(kLast, false);
    assert.equal(playhead(), 24000);
    keys.select(kFirst, false);
    assert.equal(playhead(), 0);

    keys.select(kLast, true);
    keys.select(kLast, false);
    assert.deepEqual([selected().length, playhead()], [2, 0]);
    keys.select(kFirst, true);
    assert.deepEqual([selected(), playhead()], [["24000:Body/Arm"], 0]);

    keys.clear();
    assert.deepEqual(selected(), []);
    keys.select(kLast, true);
    assert.equal(playhead(), 0, "an additive pick never seeks");
    animationFocus.focusSet("walk");
    assert.deepEqual([keys.select(kFirst, false), keys.interpolation], [false, null]);
  });

  test("pressing a key selects its block; an additive press that drops the key leaves the block", () => {
    const { timeline, selection, ids, selected } = createTimeline();
    const arm = { blockId: ids.arm, path: "Body/Arm" };

    timeline.pressKey(arm, 0, false);
    assert.equal(selection.selected, ids.arm);
    selection.select(ids.body);
    timeline.pressKey(arm, 0, true);
    assert.deepEqual([selection.selected, selected()], [ids.body, []]);
    timeline.pressKey(arm, 24000, true);
    assert.equal(selection.selected, ids.arm);
  });

  test("the key menu acts on the selection: interpolation, copy, and delete in one undo step", async() => {
    const { timeline, keys, history, clipScope, animationSession, ticks } = createTimeline();
    assert.equal(timeline.keyMenu().items.length, 0, "no menu without a selected key");
    keys.select(kFirst, false);
    keys.select(kLast, true);

    await timeline.keyMenu().run("step", MENU_POINT);
    assert.equal(keys.interpolation, "step");
    const [interpolation] = timeline.keyMenu().items;
    assert.ok(interpolation !== "separator" && interpolation.items !== undefined);
    assert.deepEqual(
      interpolation.items.map((item) => item !== "separator" && item.disabled),
      [true, false, false],
      "the current interpolation is disabled"
    );

    await runMenuItem(timeline.keyMenu(), "Copy");
    await runMenuItem(timeline.keyMenu(), "Delete");
    assert.deepEqual(ticks(), []);
    history.undo(clipScope);
    assert.deepEqual(ticks(), [0, 24000]);
    animationSession.seek(6000);
    keys.paste();
    assert.ok(ticks().includes(6000), "the copied keys paste at the playhead");
  });

  test("the inspector shows the keys' interpolation, mixed when they differ, and sets it as one step", () => {
    const { inspector, set, clipId, source, history, clipScope, keys, interpolations } = createTimeline();
    assert.deepEqual([inspector.state], [null]);
    inspector.applyInterpolation("step");
    assert.deepEqual(interpolations(), ["linear", "linear"], "no key is selected");
    set.writeKey(clipId, "Body/Arm", "position", animationKeyAt(24000, 2, "smooth"));

    keys.select(kFirst, false);
    assert.deepEqual(inspector.state, { title: "Arm @ frame 0", interpolation: "linear", editable: true });
    inspector.applyInterpolation("step");
    assert.equal(history.state(clipScope).undoLabel, "Set interpolation of Arm");
    history.undo(clipScope);

    keys.select(kLast, true);
    assert.deepEqual(inspector.state, { title: "2 keys", interpolation: "mixed", editable: true });
    inspector.applyInterpolation("step");
    assert.deepEqual([interpolations(), inspector.state?.interpolation], [["step", "step"], "step"]);
    assert.equal(history.state(clipScope).undoLabel, "Set interpolation of 2 keys");
    history.undo(clipScope);
    assert.deepEqual(interpolations(), ["linear", "smooth"]);

    source.room("walk").changeRights("read");
    assert.equal(inspector.state?.editable, false);
  });
});

describe("TimelineController", () => {
  test("moves the playhead without rendering the rows again, on whole frames of the clip", () => {
    const { timeline, animationSession, animationFocus, calls, playhead } = createTimeline();
    const { renders } = calls;

    animationSession.seek(6000);
    animationSession.seek(48000);
    animationSession.seek(24000);
    assert.deepEqual(calls.playheads.slice(-3), [0.25, null, 1]);
    for (const [fraction, tick] of [[0.26, 6000], [2, 24000], [-1, 0]]) {
      timeline.seekFraction(fraction);
      assert.equal(playhead(), tick, String(fraction));
    }
    assert.equal(calls.renders, renders);

    animationFocus.focusSet("walk");
    timeline.seekFraction(1);
    assert.deepEqual([timeline.view, playhead()], [null, 0]);
  });

  test("shows peers on the same clip only, within its length, and rings their keys", () => {
    const { presence, clipId, view } = createTimeline();
    const wave = animationKey("walk", clipId);
    const keys = [kLast];
    const { rows } = view();

    presence.animateCursors = [
      { peer: BOB, cursor: { clip: wave, tick: 12000, keys } },
      { peer: { ...BOB, clientId: "ann", color: "#ann" }, cursor: { clip: wave, tick: 48000, keys } },
      { peer: { ...BOB, clientId: "eve" }, cursor: { clip: animationKey("walk", "run"), tick: 6000, keys } }
    ];

    assert.deepEqual(view().peers.map(({ peer }) => peer.clientId), ["bob"]);
    assert.deepEqual([...view().peerKeys], [["24000:Body/Arm", "#ff0000"]]);
    assert.equal(view().rows, rows, "peer cursors leave the rows alone");
  });

  test("lists keyed blocks and the selected one in hierarchy order, with each key's interpolation", () => {
    const { set, clipId, selection, ids, view } = createTimeline();
    set.writeKey(clipId, "Body/Arm", "scale", animationKeyAt(0, 1, "step"));
    assert.deepEqual(view().rows.map(({ name }) => name), ["Arm"]);

    selection.select(ids.body);

    assert.deepEqual(view().rows, [
      { blockId: ids.body, name: "Body", path: "Body", keys: [], selected: true },
      {
        blockId: ids.arm,
        name: "Arm",
        path: "Body/Arm",
        keys: [{ tick: 0, interpolation: "mixed" }, { tick: 24000, interpolation: "linear" }],
        selected: false
      }
    ]);
  });

  test("lists the clip's unbound tracks with their state and keys until they are rebound", async() => {
    const { timeline, set, clipId, document, access, view } = createTimeline();
    set.writeKey(clipId, "Body/Leg", "position", animationKeyAt(12000, 0, "step"));
    document.remapAnimationTrack("walk", "Body/Arm", null);
    assert.deepEqual(view().unbound, [
      {
        path: "Body/Arm",
        name: "Arm",
        state: "ignored",
        keys: [{ tick: 0, interpolation: "linear" }, { tick: 24000, interpolation: "linear" }]
      },
      { path: "Body/Leg", name: "Leg", state: "missing", keys: [{ tick: 12000, interpolation: "step" }] }
    ]);

    document.clearAnimationTrackRemap("walk", "Body/Arm");
    await runMenuItem(timeline.rebindMenu("Body/Leg"), "Body");
    assert.deepEqual(view().unbound, []);
    access.grant("hierarchy");
    assert.deepEqual(timeline.rebindMenu("Body/Leg").items, []);
  });
});
