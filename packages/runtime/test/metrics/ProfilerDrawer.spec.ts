// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type {
  RuntimeKeyboard
} from "../../src/contract/RuntimeBackend.ts";
import { ProfilerDrawer } from "../../src/metrics/ProfilerDrawer.ts";

class FakeKeyboard implements RuntimeKeyboard {
  listeners = new Map<string, (event: KeyboardEvent) => void>();

  on(
    code: string,
    listener: (event: KeyboardEvent) => void
  ): void {
    this.listeners.set(code, listener);
  }

  off(
    code: string
  ): void {
    this.listeners.delete(code);
  }

  press(
    code: string
  ): void {
    this.listeners.get(code)?.(new KeyboardEvent("keydown", { code }));
  }
}

describe("ProfilerDrawer", () => {
  it("opens a bottom dock of its own over the page", () => {
    const stats = new StatsRecorder();
    const drawer = new ProfilerDrawer(stats, new CaptureRecorder(stats), new FakeKeyboard(), {
      title: "Game profiler",
      hidden: true
    });

    const dock = document.querySelector("jolly-dock");
    assert.ok(dock);
    assert.equal(dock.side, "bottom");
    assert.equal(dock.hidden, true);
    assert.equal(drawer.hidden, true);
    assert.equal(dock.querySelector("jolly-pane")?.heading, "Game profiler");
    assert.ok(dock.contains(drawer.element));

    drawer.dispose();
    assert.equal(document.querySelector("jolly-dock"), null);
  });

  it("toggles with its key until disposed", () => {
    const stats = new StatsRecorder();
    const keyboard = new FakeKeyboard();
    const drawer = new ProfilerDrawer(stats, new CaptureRecorder(stats), keyboard, {
      toggleKey: "F9"
    });

    keyboard.press("F9");
    assert.equal(drawer.hidden, true);
    keyboard.press("F9");
    assert.equal(drawer.hidden, false);

    drawer.dispose();
    assert.equal(keyboard.listeners.size, 0);
  });
});
