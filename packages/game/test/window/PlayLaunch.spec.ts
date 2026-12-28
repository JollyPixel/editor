// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PlayLaunch } from "#src/window/PlayLaunch.ts";

// CONSTANTS
const kRoot = "https://games.example/studio/";

describe("PlayLaunch", () => {
  test("reads back each launch from the play page URL it writes", () => {
    for (const [options, search] of [
      [{ start: "arena" }, "?start=arena"],
      [{ start: "arena", offline: "my game" }, "?start=arena&offline=my+game"],
      [{ start: "arena", stats: true, profile: true }, "?start=arena&stats=&profile="],
      [{ start: "arena", gpuTime: true }, "?start=arena&gpu-time="],
      [{ start: "arena", profile: true, gpuTime: false }, "?start=arena&profile="],
      [{ start: null, debug: "ecs.*,three" }, "?debug=ecs.*%2Cthree"],
      [{ start: null, debug: "" }, "?debug="]
    ] as const) {
      const launch = new PlayLaunch(options);
      const url = launch.url(kRoot);

      assert.equal(url.href, `${kRoot}play/${search}`);
      assert.deepEqual(PlayLaunch.parse(url), launch);
    }
  });

  test("times the GPU of a profiled game", () => {
    assert.equal(new PlayLaunch({ start: "arena", profile: true }).gpuTime, true);
    assert.equal(new PlayLaunch({ start: "arena" }).gpuTime, false);
  });

  test("names neither a scene nor an offline project left empty, and skips other parameters", () => {
    assert.deepEqual(
      PlayLaunch.parse(`${kRoot}play/?start=&offline=&worker=`),
      new PlayLaunch({ start: null })
    );
  });
});
