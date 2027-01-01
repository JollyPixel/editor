// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ALARM,
  createSignalGame,
  door,
  lever,
  OPEN
} from "../../helpers/scene/signalGame.ts";

describe("scene connections of persistent actors", () => {
  for (const kept of ["lever", "door"]) {
    test(`reach the new scene when the ${kept} is persistent, once per signal`, async() => {
      const game = createSignalGame();
      const actors = [lever(OPEN, { signal: "pulled", emit: ALARM }), door()];
      await game.load(...actors);
      game.actor(kept).persistent = true;
      await game.load(...actors);
      game.pull();
      assert.deepEqual([game.calls(), game.warnings], [[[4]], []]);
    });
  }

  test("are not wired twice between two persistent actors", async() => {
    const game = createSignalGame();
    const actors = [lever(OPEN, { signal: "pulled", emit: ALARM }), door()];
    let alarms = 0;
    game.alarm.connect(() => alarms++);
    await game.load(...actors);
    game.actor("lever").persistent = true;
    game.actor("door").persistent = true;
    await game.load(...actors);
    game.pull();
    assert.deepEqual([game.calls(), alarms], [[[4]], 1]);
  });

  test("fire once per scene that loads, even between two persistent actors", async() => {
    const game = createSignalGame();
    const actors = [lever({ ...OPEN, once: true }), door()];
    await game.load(...actors);
    game.actor("lever").persistent = true;
    game.actor("door").persistent = true;
    game.pull();
    game.pull();
    assert.deepEqual(game.calls(), [[4]]);

    await game.load(...actors);
    game.pull();
    game.pull();
    assert.deepEqual(game.calls(), [[4], [4]]);
  });
});
