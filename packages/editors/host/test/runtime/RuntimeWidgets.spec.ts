// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { RuntimeWidgets } from "#src/runtime/RuntimeWidgets.ts";
import { createWidgetHost } from "../helpers/runtime/widgetHost.ts";

test("RuntimeWidgets follows the preferences, and keeps in them what the console shows or hides", () => {
  const host = createWidgetHost();
  const preferences = new Preferences({
    overrides: [["runtime", { stats: false, profiler: true }]]
  });
  const widgets = new RuntimeWidgets(host);
  function hidden() {
    return [host.metrics.hud, host.profiler, host.viewHelper].map((widget) => widget?.hidden);
  }

  widgets.follow(preferences);
  assert.deepEqual(hidden(), [true, false, false]);

  preferences.receive("runtime", {});
  assert.deepEqual(hidden(), [false, true, false]);

  widgets.show("stats", false);
  widgets.show("profiler", true);
  assert.deepEqual(hidden(), [true, false, false]);
  assert.deepEqual(preferences.overrides("runtime"), {
    stats: false,
    profiler: true
  });
});
