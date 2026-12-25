// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { InvalidEntryError } from "@jolly-pixel/asset.common";
import { CommandHistory } from "@jolly-pixel/history";

// Import Internal Dependencies
import {
  AnimationDocument,
  type AnimationChange
} from "#src/model/AnimationDocument.ts";
import {
  animationChangeLabel,
  invertAnimationCommand
} from "#src/model/command/animationCommands.ts";
import { animationHistoryKeys } from "#src/model/history/animationHistoryKeys.ts";
import type { AnimationCommand } from "#src/network/types.ts";
import {
  key,
  keySet
} from "../helpers/clips.ts";

type Edit = (document: AnimationDocument) => unknown;

function setup() {
  const document = new AnimationDocument();
  document.renameRig("Humanoid");
  document.addClip({ id: "walk", name: "Walk" });
  document.addClip({ id: "run", name: "Run" });
  document.writeKey("walk", "body/arm", "rotation", key(0, 0));
  document.writeKey("walk", "body/arm", "rotation", key(12000, 90));
  document.writeKey("walk", "body/arm", "position", key(6000, 1));
  const changes: AnimationChange[] = [];
  document.on("change", (change) => changes.push(change));
  const history = new CommandHistory<"animate">();
  history.register({
    id: "set:humanoid",
    document,
    keys: animationHistoryKeys(document.set),
    resolveScope: () => "animate"
  });

  return { document, changes, history };
}

describe("AnimationDocument", () => {
  test("adds a clip with defaults, refusing a taken id", () => {
    const { document } = setup();

    const id = document.addClip({ name: "Idle" });

    assert.ok(id);
    assert.match(id, /^[0-9A-Za-z]{12}$/);
    assert.deepEqual(document.set.clip(id)?.toJSON(), {
      id,
      name: "Idle",
      length: 24000,
      fps: 24,
      loop: false,
      tracks: []
    });
    assert.equal(document.addClip({ id, name: "Again" }), null);
  });

  test("adds a clip before another, copying its tracks, and rounds key values to four decimals", () => {
    const { document, changes } = setup();
    const noisy = {
      tick: 0,
      value: { x: 0.006363961030678927, y: 5.5e-19, z: -0.00001 },
      interpolation: "smooth" as const
    };
    const rounded = { ...noisy, value: { x: 0.0064, y: 0, z: 0 } };

    const tracks = [{ path: "ring", rotation: [noisy] }];
    document.addClip({ id: "spin", name: "Spin", tracks, beforeId: "run" });
    document.writeKey("spin", "ring", "position", noisy);
    noisy.value.x = 9;

    assert.deepEqual([...document.set.clipIds()], ["walk", "spin", "run"]);
    assert.deepStrictEqual(document.set.clip("spin")?.toJSON().tracks, [
      { path: "ring", position: [rounded], rotation: [rounded] }
    ]);
    const [{ command }] = changes;
    assert.ok(command.action === "clip-added");
    assert.notEqual(command.clip.tracks[0].rotation?.[0].value.x, 9);
  });

  const kEdits: [label: string, edit: Edit][] = [
    ["Rename rig", (document) => document.renameRig("Quadruped")],
    ["Add clip Idle", (document) => document.addClip({ name: "Idle", beforeId: "run" })],
    ["Delete clip Walk", (document) => document.removeClip("walk")],
    ["Rename clip Walk", (document) => document.changeClip("walk", { name: "Stroll", fps: 30 })],
    ["Edit clip Walk", (document) => document.changeClip("walk", { length: 500, loop: true })],
    ["Move clip Run", (document) => document.moveClip("run", "walk")],
    ["Move clip Walk", (document) => document.moveClip("walk")],
    ["Key leg", (document) => document.writeKey("walk", "body/leg", "scale", key(0, 2))],
    ["Key arm", (document) => document.writeKey("walk", "body/arm", "rotation", key(12000, 45))],
    ["Delete key of arm", (document) => document.removeKey("walk", "body/arm", "position", 6000)],
    ["Delete track arm", (document) => document.removeTrack("walk", "body/arm")],
    ["Rename track ARM", (document) => document.renameTrack("walk", "body/ARM", "Torso/Hand")]
  ];

  for (const [label, edit] of kEdits) {
    test(`labels an edit, and undoes it by its inverse or its image: ${label}`, () => {
      const { document, changes } = setup();
      const before = document.set.toJSON();

      edit(document);
      const edited = document.set.toJSON();
      assert.notDeepEqual(edited, before);
      const [change] = changes;
      assert.equal(change.origin, "local");
      assert.equal(animationChangeLabel(change), label);

      document.revert([change.image]);
      assert.deepEqual(document.set.toJSON(), before);

      document.load(edited);
      for (const command of change.inverse) {
        assert.notEqual(document.applyStep(command), null, command.action);
      }
      assert.deepEqual(document.set.toJSON(), before);
    });
  }

  test("reverts the images of several commands, newest first", () => {
    const { document, changes } = setup();
    const before = document.set.toJSON();

    document.renameRig("Quadruped");
    document.renameRig("Biped");
    document.writeKey("walk", "leg", "position", key(0, 1));
    document.changeClip("walk", { name: "Stroll" });
    document.removeClip("run");
    document.addClip({ name: "Jump", beforeId: "walk" });
    document.revert(changes.map(({ image }) => image));

    assert.deepEqual(document.set.toJSON(), before);
  });

  test("computes no inverse for a remote edit, and refuses one for a command the set would refuse", () => {
    const { document, changes } = setup();

    document.applyRemote({ action: "rig-renamed", rig: "Peer" });
    assert.deepEqual(changes.map(({ origin, inverse }) => [origin, inverse]), [["remote", []]]);

    const refused: AnimationCommand[] = [
      { action: "clip-removed", id: "missing" },
      { action: "key-removed", clipId: "walk", path: "body/arm", channel: "scale", tick: 0 },
      { action: "track-removed", clipId: "walk", path: "missing" }
    ];
    for (const command of refused) {
      assert.throws(() => invertAnimationCommand(document.set, command), InvalidEntryError, command.action);
    }
  });
});

describe("animationHistoryKeys", () => {
  test("a peer edit refuses the undo of an edit of the same value only", () => {
    function writeKey(
      document: AnimationDocument
    ): void {
      document.writeKey("walk", "Body/Leg", "position", key(0, 1));
    }
    function rename(
      document: AnimationDocument
    ): void {
      document.changeClip("walk", { name: "Stroll" });
    }
    const cases: [name: string, edit: Edit, peer: AnimationCommand, canUndo: boolean][] = [
      ["same key", writeKey, keySet("BODY/LEG", "position", key(0, 9)), false],
      ["key on another tick", writeKey, keySet("body/leg", "position", key(12, 5)), true],
      ["same clip field", rename, { action: "clip-changed", id: "walk", patch: { name: "Peer" } }, false],
      ["another clip field", rename, { action: "clip-changed", id: "walk", patch: { fps: 30 } }, true],
      ["rig", (document) => document.renameRig("Mine"), { action: "rig-renamed", rig: "Peer" }, false],
      [
        "same clip moved",
        (document) => document.moveClip("run", "walk"),
        { action: "clip-moved", id: "run" },
        false
      ],
      [
        "key inside the clip added",
        (document) => document.addClip({ id: "jump", name: "Jump" }),
        keySet("Body", "scale", key(0, 2), "jump"),
        false
      ]
    ];

    for (const [name, edit, peer, canUndo] of cases) {
      const { document, history } = setup();
      edit(document);
      document.applyRemote(peer, "peer");

      const { refused, ...state } = history.state("animate");
      assert.equal(state.canUndo, canUndo, name);
      assert.deepEqual(
        refused.map((step) => step.refused),
        canUndo ? [] : [{ reason: "peer", clientId: "peer" }],
        name
      );
    }
  });

  test("undoing a clip removal re-adds it last when its old neighbour is gone", () => {
    const { document, history } = setup();

    document.removeClip("walk");
    document.applyRemote({ action: "clip-removed", id: "run" });

    assert.equal(history.undo("animate"), true);
    assert.deepEqual([...document.set.clipIds()], ["walk"]);
  });
});
