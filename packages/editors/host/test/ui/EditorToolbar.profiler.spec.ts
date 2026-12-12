// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Profiler } from "@jolly-pixel/runtime";

// Import Internal Dependencies
import { ProfilerDock } from "#src/runtime/ProfilerDock.ts";
import {
  mountToolbar as mount,
  query
} from "../helpers/ui/toolbar.ts";
import { captureLogs } from "../helpers/logs.ts";
import { createProfilerPage } from "../helpers/runtime/profilerPage.ts";

function createProfiler(): ProfilerDock {
  return new ProfilerDock({
    mountProfiler: () => Promise.withResolvers<Profiler>().promise
  });
}

function attach(
  profiler: ProfilerDock
): void {
  profiler.attach({
    root: createProfilerPage().root,
    logger: captureLogs().logger
  });
}

function toggle(
  element: HTMLElement
): HTMLElementTagNameMap["jolly-button"] | null {
  return query<HTMLElementTagNameMap["jolly-button"]>(
    element as HTMLElementTagNameMap["jolly-editor-toolbar"],
    "#profiler-toggle"
  );
}

describe("EditorToolbar profiler toggle", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("shows no toggle until a profiler dock is attached", async() => {
    const profiler = createProfiler();
    const element = await mount(null, null, { profiler });

    assert.equal(toggle(element), null);
    assert.ok(element.hasAttribute("empty"));

    attach(profiler);
    await element.updateComplete;

    assert.ok(toggle(element));
    assert.ok(!element.hasAttribute("empty"));
  });

  test("toggles the dock and shows it pressed while shown", async() => {
    const profiler = createProfiler();
    attach(profiler);
    const element = await mount(null, null, { profiler });

    toggle(element)!.click();
    await element.updateComplete;

    assert.equal(profiler.state, "shown");
    assert.equal(toggle(element)!.pressed, true);
  });

  test("is disabled with the block reason as its title", async() => {
    const profiler = createProfiler();
    attach(profiler);
    const element = await mount(null, null, { profiler });

    profiler.block("Close the timeline to profile");
    await element.updateComplete;

    assert.equal(toggle(element)!.disabled, true);
    assert.equal(toggle(element)!.title, "Close the timeline to profile");
  });
});
