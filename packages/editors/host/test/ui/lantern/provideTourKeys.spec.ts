// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import {
  CAMERA_PREFERENCES,
  provideTourKeys
} from "#src/index.ts";
import { createLantern } from "../../helpers/ui/lantern.ts";

test("provideTourKeys labels the keys the user bound, as their keyboard prints them", () => {
  const { lantern } = createLantern();
  const preferences = new Preferences({
    overrides: [["camera", { forward: ["KeyW"], up: [] }]]
  });
  provideTourKeys({
    lantern,
    preferences,
    scope: CAMERA_PREFERENCES,
    layout: { layout: new Map([["KeyW", "z"]]) }
  });

  for (const [action, expected] of [
    ["forward", ["Z"]],
    ["down", ["Shift"]],
    ["up", []],
    ["flySpeed", undefined]
  ] as const) {
    assert.deepEqual(lantern.keys.labels(`camera.${action}`), expected, action);
  }

  preferences.assign(CAMERA_PREFERENCES, "forward", ["KeyE"]);
  assert.deepEqual(lantern.keys.labels("camera.forward"), ["E"]);
});
