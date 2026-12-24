// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import { createRuntime } from "../helpers/createRuntime.ts";
import { stubProperty } from "../helpers/stubProperty.ts";

describe("runtimePixelRatio", () => {
  const desktop = {
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0",
    platform: "Win32",
    maxTouchPoints: 0
  };
  const mac = {
    ...desktop,
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
    platform: "MacIntel"
  };

  for (const [title, device, display, expected] of [
    ["the display ratio", desktop, 1.25, 1.25],
    ["at most 2 on a desktop", desktop, 3, 2],
    ["at most 2 on a Mac", mac, 3, 2],
    ["at most 1.5 on an iPad posing as a Mac", { ...mac, maxTouchPoints: 5 }, 3, 1.5],
    ["at most 1.5 on an iPad platform", { ...desktop, platform: "iPad" }, 3, 1.5],
    ["at most 1.5 on Android", { ...desktop, userAgent: "Mozilla/5.0 (Linux; Android 14)" }, 3, 1.5],
    ["at most 1.5 on an iPhone", { ...desktop, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS)" }, 3, 1.5],
    ["at most 1.5 on an iPad", { ...desktop, userAgent: "Mozilla/5.0 (iPad; CPU OS 18_0)" }, 3, 1.5]
  ] as const) {
    test(`hands the backend ${title}`, async(t) => {
      stubProperty(t, globalThis, "navigator", device);
      stubProperty(t, window, "devicePixelRatio", display);
      const { runtime, backend } = createRuntime(t);
      await runtime.load({ skipLoadingScreen: true });

      assert.deepEqual(backend.pixelRatios, [expected]);
    });
  }
});
