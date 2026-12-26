// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { AnimationPlayer } from "#src/player/AnimationPlayer.ts";
import {
  liftClip,
  loadedPlayer,
  rounded,
  spinClip
} from "../helpers/viewers.ts";

describe("AnimationPlayer", () => {
  test("lists the first clip of each name and selects the first one", () => {
    const { root, player } = loadedPlayer();
    player.load(root, [spinClip(), liftClip(), new THREE.AnimationClip("spin", 5, [])]);

    assert.deepEqual(player.clips, [
      { name: "spin", duration: 1 },
      { name: "lift", duration: 2 }
    ]);
    assert.deepEqual([player.selected, player.duration], ["spin", 1]);
  });

  test("poses the model at the scrubbed time, within the clip, without playing", () => {
    const { root, player } = loadedPlayer();

    for (const [time, posed] of [[0.25, 0.25], [-1, 0], [3, 1]]) {
      player.seek(time);
      assert.deepEqual(
        [player.playing, player.time, root.rotation.y],
        [false, posed, posed]
      );
      player.update(0.1);
      assert.equal(player.time, posed);
    }
  });

  test("plays the newly selected clip from its start while playing", () => {
    const { root, player } = loadedPlayer();
    player.play();
    player.update(0.3);

    player.select("lift");
    player.update(0.5);
    assert.equal(player.playing, true);
    assert.deepEqual(
      [player.time, root.position.y, root.rotation.y].map(rounded),
      [0.5, 0.5, 0]
    );
  });

  test("resumes where it paused and returns to the rest pose on stop", () => {
    const { root, player } = loadedPlayer();
    player.toggle();
    player.update(0.5);
    player.toggle();
    player.update(0.2);
    player.select("spin");
    assert.deepEqual([player.state, player.time], ["paused", 0.5]);

    player.toggle();
    player.update(0.25);
    assert.deepEqual([player.state, player.time], ["playing", 0.75]);

    player.stop();
    assert.deepEqual(
      [player.state, player.time, root.rotation.y],
      ["stopped", 0, 0]
    );
  });

  test("applies the speed it was given before the model loaded", () => {
    const requestFrame = mock.fn();
    const player = new AnimationPlayer(requestFrame);
    player.speed = 2;
    player.load(new THREE.Object3D(), [spinClip()]);

    player.play();
    player.update(0.1);
    assert.equal(rounded(player.time), 0.2);
    assert.equal(requestFrame.mock.callCount(), 3);
  });

  test("reports the end of a clip that does not loop and holds its last pose", () => {
    const steps = [
      (player: AnimationPlayer) => player.select("lift"),
      (player: AnimationPlayer) => {
        player.loop = false;
      }
    ];

    for (const order of [steps, steps.toReversed()]) {
      const { root, player } = loadedPlayer();
      order.forEach((step) => step(player));
      player.play();
      const changed = mock.fn();
      player.subscribe("change", changed);

      player.update(2.1);
      assert.deepEqual(
        [player.state, player.time, root.position.y],
        ["stopped", 0, 2]
      );
      assert.equal(changed.mock.callCount(), 1);
    }
  });
});
