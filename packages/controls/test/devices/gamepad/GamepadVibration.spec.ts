// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { GamepadVibration } from "../../../src/index.ts";
import * as mocks from "../../mocks/index.ts";

describe("Controls.GamepadVibration", () => {
  test("resolves false until it wraps an actuator", async() => {
    const vibration = new GamepadVibration();
    assert.equal(vibration.canVibrate, false);
    assert.equal(await vibration.pulse(1, 200), false);
    assert.equal(await vibration.stop(), false);

    vibration.actuator = mocks.GamepadHapticActuator();
    assert.equal(vibration.canVibrate, true);
    assert.equal(await vibration.pulse(1, 200), true);
  });

  test("pulse() plays a dual rumble by default and forwards custom options", async() => {
    const actuator = mocks.GamepadHapticActuator();
    const vibration = new GamepadVibration(actuator);
    const custom = { startDelay: 50, strongMagnitude: 1, weakMagnitude: 0.2 };

    await vibration.pulse(0.6, 250);
    await vibration.pulse(0.6, 250, { ...custom, effectType: "trigger-rumble" });

    assert.deepEqual(actuator.playEffect.mock.calls.map((call) => call.arguments), [
      ["dual-rumble", { duration: 250, startDelay: 0, strongMagnitude: 0.6, weakMagnitude: 0.6 }],
      ["trigger-rumble", { duration: 250, ...custom }]
    ]);
  });

  test("resolves false when the effect is preempted, and resets on stop", async() => {
    const actuator = mocks.GamepadHapticActuator();
    const vibration = new GamepadVibration(actuator);
    actuator.playEffect.mock.mockImplementationOnce(() => Promise.resolve("preempted"));

    assert.equal(await vibration.pulse(1, 200), false);
    assert.equal(await vibration.stop(), true);
    assert.equal(actuator.reset.mock.callCount(), 1);
  });
});
