// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { EnergySaving } from "#src/runtime/EnergySaving.ts";
import {
  BatteryPower,
  type BatteryRequest
} from "#src/runtime/BatteryPower.ts";

class FakeBattery extends EventTarget {
  charging: boolean;

  constructor(
    charging = true
  ) {
    super();
    this.charging = charging;
  }

  plug(
    charging: boolean
  ): void {
    this.charging = charging;
    this.dispatchEvent(new Event("chargingchange"));
  }
}

function setup(
  request: BatteryRequest | null = null,
  maxFps = Infinity
) {
  const cap = { maxFps };

  return {
    cap,
    saving: new EnergySaving(cap, new BatteryPower(request))
  };
}

describe("EnergySaving", () => {
  test("is off by default, caps at 30 fps at most when always on, and restores the cap", () => {
    for (const [maxFps, saved] of [
      [Infinity, 30],
      [20, 20]
    ]) {
      const { cap, saving } = setup(null, maxFps);
      assert.equal(saving.mode, "off");
      assert.equal(saving.active, false);

      saving.mode = "always";
      assert.equal(saving.active, true);
      assert.equal(cap.maxFps, saved);

      saving.mode = "off";
      assert.equal(cap.maxFps, maxFps);
    }
  });

  test("on battery caps while the battery discharges, until switched off", async() => {
    const battery = new FakeBattery();
    const { cap, saving } = setup(() => Promise.resolve(battery));
    saving.mode = "battery";
    await setImmediate();
    assert.equal(cap.maxFps, Infinity);

    battery.plug(false);
    assert.equal(saving.active, true);
    assert.equal(cap.maxFps, 30);
    battery.plug(true);
    assert.equal(cap.maxFps, Infinity);

    saving.mode = "off";
    battery.plug(false);
    assert.equal(cap.maxFps, Infinity);
  });

  test("on battery caps at once when it already discharges, and never without a battery status", async() => {
    for (const [request, expected] of [
      [() => Promise.resolve(new FakeBattery(false)), 30],
      [() => Promise.reject(new Error("blocked by permissions policy")), Infinity],
      [null, Infinity]
    ] satisfies [BatteryRequest | null, number][]) {
      const { cap, saving } = setup(request);

      saving.mode = "battery";
      await setImmediate();

      assert.equal(cap.maxFps, expected);
    }
  });

  test("follows the energySaving preference until disposed", () => {
    const { cap, saving } = setup();
    const preferences = new Preferences({
      overrides: [["runtime", { energySaving: "always" }]]
    });

    saving.follow(preferences);
    assert.equal(cap.maxFps, 30);
    preferences.receive("runtime", {});
    assert.equal(cap.maxFps, Infinity);

    preferences.receive("runtime", { energySaving: "always" });
    saving.dispose();
    assert.equal(cap.maxFps, Infinity);
    preferences.receive("runtime", {});
    preferences.receive("runtime", { energySaving: "always" });
    assert.equal(cap.maxFps, Infinity);
  });
});
