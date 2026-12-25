// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PLAYHEAD_TAG_WIDTH,
  TagStack,
  type PlayheadTags
} from "#src/panes/track/TagStack.ts";

function arrange(
  ...playheads: [position: number, ...names: string[]][]
): PlayheadTags[] {
  return new TagStack(PLAYHEAD_TAG_WIDTH * 10).arrange(
    playheads.map(([position, ...names]) => {
      return {
        clientId: names[0],
        color: "red",
        position,
        tags: names.map((name) => {
          return { key: name, name, color: "red" };
        })
      };
    })
  );
}

describe("TagStack", () => {
  test("lifts a later playhead's tags only above a stack they would cover", () => {
    for (const [first, second, row] of [[0.1, 0.5, 0], [0.5, 0.5001, 2], [0.5001, 0.5, 2], [0.95, 0.76, 2]]) {
      assert.deepEqual(
        arrange([first, "alice", "bob"], [second, "carol"]).map((tags) => tags.row),
        [0, row],
        `${first} then ${second}`
      );
    }
  });

  test("turns tags toward the left only near the end of the wave", () => {
    assert.deepEqual(
      arrange([0.5, "alice"], [0.95, "bob"]).map(({ flipped }) => flipped),
      [false, true]
    );
  });

  test("folds names past the third into a count", () => {
    const [three, four] = arrange([0, "a", "b", "c"], [0.5, "a", "b", "c", "d"])
      .map(({ labels }) => labels.map(({ name }) => name));

    assert.deepEqual(three, ["a", "b", "c"]);
    assert.deepEqual(four, ["a", "b", "+2"]);
  });
});
