// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { EnvironmentSwitch } from "#src/index.ts";

test("EnvironmentSwitch starts a section from defaults, and keeps what the new kind shares", () => {
  const { fog, sky, sun, glow } = EnvironmentSwitch;
  const linear = { kind: "linear", color: "#123456", near: 1, far: 2 } as const;
  const color = { kind: "color", color: "#123456" } as const;
  const { sun: studioSun } = Systems.ENVIRONMENT_PRESETS.studio;

  assert.deepEqual(fog({ kind: "none" }, "linear"), { kind: "linear", color: "#c8d2dc", near: 10, far: 100 });
  assert.deepEqual(fog(linear, "exp2"), { kind: "exp2", color: "#123456", density: 0.02 });
  assert.deepEqual(fog(linear, "none"), { kind: "none" });
  assert.equal(fog(linear, "linear"), linear);

  assert.deepEqual(sky({ kind: "day" }, "color"), { kind: "color", color: "#20252b" });
  assert.deepEqual(sky(color, "night"), { kind: "night" });
  assert.equal(sky(color, "color"), color);

  for (const [start, initial, existing] of [
    [sun, studioSun, { color: "#ffffff", intensity: 1, azimuth: 0, elevation: 5 }],
    [glow, { strength: 1, radius: 0.4 }, { strength: 2, radius: 1 }]
  ] as [(value: unknown, enabled: boolean) => unknown, unknown, unknown][]) {
    assert.deepEqual(start(null, true), initial);
    assert.equal(start(existing, true), existing);
    assert.equal(start(existing, false), null);
  }
});
