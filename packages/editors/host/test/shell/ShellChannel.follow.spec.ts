// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { ShellChannel } from "#src/shell/ShellChannel.ts";
import type { ShellProjectJSON } from "#src/shell/ShellProject.ts";
import {
  fakeShell,
  type ShellFixture
} from "../helpers/shell.ts";

interface Following {
  launch: ShellFixture;
  listen(
    shell: ShellChannel,
    hear: (...heard: unknown[]) => void,
    signal: AbortSignal
  ): void;
  message: (value: unknown) => object;
  pushed: unknown[];
  heard: unknown[][];
  last: unknown;
  late: unknown[][];
}

// CONSTANTS
const kDark = { theme: "dark", density: "default" } as const;
const kLight = { theme: "light", density: "default" } as const;
const kFollowings: Record<string, Following> = {
  appearance: {
    launch: { appearance: kDark },
    listen: (shell, hear, signal) => shell.onAppearance(hear, signal),
    message: (appearance) => {
      return { type: "jolly-appearance", appearance };
    },
    pushed: [{ theme: "pink", density: "default" }, kLight],
    heard: [[kDark], [kLight]],
    last: kDark,
    late: [[kDark]]
  },
  preferences: {
    launch: { preferences: { runtime: { stats: false }, lantern: { seen: [] } } },
    listen: (shell, hear, signal) => shell.onPreferences(hear, signal),
    message: (overrides) => {
      return { type: "jolly-preferences", scope: "runtime", overrides };
    },
    pushed: [undefined, { stats: true }],
    heard: [["runtime", { stats: false }], ["lantern", { seen: [] }], ["runtime", { stats: true }]],
    last: {},
    late: [["runtime", {}], ["lantern", { seen: [] }]]
  },
  project: {
    launch: { project: project(["World"], "y") },
    listen: (shell, hear, signal) => shell.onProject(({ layerNames, runtimeOptions }) => {
      hear({ layers: layerNames.toJSON(), runtimeOptions });
    }, signal),
    message: (pushed) => {
      return { type: "jolly-project", project: pushed };
    },
    pushed: [{ layers: "World" }, project(["World", "UI"], "xy")],
    heard: [[project(["World"], "y")], [project(["World", "UI"], "xy")]],
    last: project([], "off"),
    late: [[project([], "off")]]
  },
  visibility: {
    launch: { visible: false },
    listen: (shell, hear, signal) => shell.onVisibility(hear, signal),
    message: (visible) => {
      return { type: "jolly-visibility", visible };
    },
    pushed: [true, true, "hidden", false],
    heard: [[false], [true], [false]],
    last: true,
    late: [[true]]
  },
  "followed person": {
    launch: { followPeer: "ada" },
    listen: (shell, hear, signal) => shell.onFollowPeer(hear, signal),
    message: (personId) => {
      return { type: "jolly-follow-peer", personId };
    },
    pushed: [4, "bob"],
    heard: [["ada"], ["bob"]],
    last: null,
    late: [[null]]
  },
  "joined person": {
    launch: { joinPeer: "ada" },
    listen: (shell, hear, signal) => shell.onJoinPeer(hear, signal),
    message: (personId) => {
      return { type: "jolly-join-peer", personId };
    },
    pushed: [null, "bob"],
    heard: [["ada"], ["bob"]],
    last: "carol",
    late: []
  },
  reveal: {
    launch: { reveal: "object:launch" },
    listen: (shell, hear, signal) => shell.onReveal(hear, signal),
    message: (key) => {
      return { type: "jolly-reveal", key };
    },
    pushed: [4, "object:later"],
    heard: [["object:launch"], ["object:later"]],
    last: "object:unread",
    late: [["object:unread"]]
  },
  "viewed version": {
    launch: {},
    listen: (shell, hear, signal) => shell.onView(hear, signal),
    message: (tag) => {
      return { type: "jolly-view", tag };
    },
    pushed: [4, "history/4", null],
    heard: [["history/4"], [null]],
    last: "v1",
    late: []
  }
};

function project(
  render: string[],
  regions: string
): ShellProjectJSON {
  return {
    layers: {
      render,
      collision: []
    },
    runtimeOptions: {
      voxelmap: { regions }
    }
  };
}

describe("ShellChannel", () => {
  for (const [name, following] of Object.entries(kFollowings)) {
    test(`hands over the ${name} of the launch, then what the shell alone pushes`, () => {
      const { launch, listen, message, pushed, heard, last, late } = following;
      const { shell, push } = fakeShell(launch);
      const first: unknown[][] = [];
      const second: unknown[][] = [];
      const listening = new AbortController();

      listen(shell, () => assert.fail("the signal was already aborted"), AbortSignal.abort());
      listen(shell, (...values) => first.push(values), listening.signal);
      push(message(last), { source: window });
      push(message(last), { origin: "http://elsewhere.test" });
      for (const value of pushed) {
        push(message(value));
      }
      listening.abort();
      push(message(last));
      listen(shell, (...values) => second.push(values), new AbortController().signal);

      assert.deepEqual(first, heard);
      assert.deepEqual(second, late);
    });
  }

  test("starts from the default project when the launch carries none", () => {
    const received: unknown[] = [];
    fakeShell().shell.onProject(({ layerNames, runtimeOptions }) => {
      received.push(layerNames.toJSON(), runtimeOptions);
    }, new AbortController().signal);

    assert.deepEqual(received, [{ render: [], collision: [] }, {}]);
  });
});
