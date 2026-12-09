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
import { BatteryPower } from "#src/runtime/BatteryPower.ts";

class FakeBattery extends EventTarget {
  charging = true;

  unplug(): void {
    this.charging = false;
    this.dispatchEvent(new Event("chargingchange"));
  }

  plug(): void {
    this.charging = true;
    this.dispatchEvent(new Event("chargingchange"));
  }
}

describe("EnergySaving", () => {
  test("leaves the render cap alone while off", () => {
    const cap = { maxFps: Infinity };

    const saving = new EnergySaving(cap, new BatteryPower(null));

    assert.equal(saving.mode, "off");
    assert.equal(saving.active, false);
    assert.equal(cap.maxFps, Infinity);
  });

  test("always caps at 30 fps and restores the cap once off", () => {
    const cap = { maxFps: Infinity };
    const saving = new EnergySaving(cap, new BatteryPower(null));

    saving.mode = "always";
    assert.equal(saving.active, true);
    assert.equal(cap.maxFps, 30);

    saving.mode = "off";
    assert.equal(cap.maxFps, Infinity);
  });

  test("keeps a cap already below 30 fps", () => {
    const cap = { maxFps: 20 };
    const saving = new EnergySaving(cap, new BatteryPower(null));

    saving.mode = "always";

    assert.equal(cap.maxFps, 20);
  });

  test("on battery caps while the battery discharges", async() => {
    const cap = { maxFps: Infinity };
    const battery = new FakeBattery();
    const saving = new EnergySaving(cap, new BatteryPower(() => Promise.resolve(battery)));

    saving.mode = "battery";
    await setImmediate();
    assert.equal(cap.maxFps, Infinity);

    battery.unplug();
    assert.equal(saving.active, true);
    assert.equal(cap.maxFps, 30);

    battery.plug();
    assert.equal(cap.maxFps, Infinity);
  });

  test("on battery caps at once when the battery already discharges", async() => {
    const cap = { maxFps: Infinity };
    const battery = new FakeBattery();
    battery.charging = false;
    const saving = new EnergySaving(cap, new BatteryPower(() => Promise.resolve(battery)));

    saving.mode = "battery";
    await setImmediate();

    assert.equal(cap.maxFps, 30);
  });

  test("on battery does nothing without the Battery Status API", async() => {
    const cap = { maxFps: Infinity };
    const saving = new EnergySaving(cap, new BatteryPower(null));

    saving.mode = "battery";
    await setImmediate();

    assert.equal(saving.active, false);
    assert.equal(cap.maxFps, Infinity);
  });

  test("on battery does nothing when the Battery Status API refuses", async() => {
    const cap = { maxFps: Infinity };
    const saving = new EnergySaving(cap, new BatteryPower(
      () => Promise.reject(new Error("blocked by permissions policy"))
    ));

    saving.mode = "battery";
    await setImmediate();

    assert.equal(cap.maxFps, Infinity);
  });

  test("stops following the battery once switched off", async() => {
    const cap = { maxFps: Infinity };
    const battery = new FakeBattery();
    const saving = new EnergySaving(cap, new BatteryPower(() => Promise.resolve(battery)));
    saving.mode = "battery";
    await setImmediate();

    saving.mode = "off";
    battery.unplug();

    assert.equal(cap.maxFps, Infinity);
  });

  test("follows the energySaving preference", () => {
    const cap = { maxFps: Infinity };
    const preferences = new Preferences({
      overrides: [["runtime", { energySaving: "always" }]]
    });
    const saving = new EnergySaving(cap, new BatteryPower(null));

    saving.follow(preferences);
    assert.equal(cap.maxFps, 30);

    preferences.receive("runtime", {});
    assert.equal(saving.mode, "off");
    assert.equal(cap.maxFps, Infinity);
  });

  test("dispose restores the cap and stops following the preference", () => {
    const cap = { maxFps: Infinity };
    const preferences = new Preferences({
      overrides: [["runtime", { energySaving: "always" }]]
    });
    const saving = new EnergySaving(cap, new BatteryPower(null));
    saving.follow(preferences);

    saving.dispose();
    assert.equal(cap.maxFps, Infinity);

    preferences.receive("runtime", {});
    preferences.receive("runtime", { energySaving: "always" });
    assert.equal(cap.maxFps, Infinity);
  });
});
