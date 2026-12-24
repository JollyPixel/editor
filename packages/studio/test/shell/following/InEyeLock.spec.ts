// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { InEyeLock } from "../../../src/shell/following/InEyeLock.ts";

function lockHarness() {
  const elements = {
    page: document.createElement("button"),
    text: document.createElement("div"),
    spared: document.createElement("button")
  };
  const log: string[] = [];
  const state = {
    locked: true
  };
  const lock = new InEyeLock({
    locked: () => state.locked,
    spared: () => [elements.spared, null],
    onEscape: () => log.push("escape"),
    onRefusedInput: () => log.push("refused")
  });
  lock.hostConnected();
  document.body.append(...Object.values(elements));

  return {
    log,
    state,
    lock,
    passes(
      name: keyof typeof elements,
      type: string,
      key?: string
    ): boolean {
      const init = {
        bubbles: true,
        cancelable: true,
        composed: true
      };

      return elements[name].dispatchEvent(key === undefined ?
        new Event(type, init) :
        new KeyboardEvent(type, { ...init, key }));
    },
    [Symbol.dispose]: () => {
      lock.hostDisconnected();
      document.body.replaceChildren();
    }
  };
}

describe("InEyeLock", () => {
  test("refuses presses, clicks and keys on the page, and lets it scroll", () => {
    using harness = lockHarness();

    for (const [name, type, key, passes] of [
      ["page", "pointerdown", undefined, false],
      ["page", "click", undefined, false],
      ["page", "keydown", "Enter", false],
      ["page", "keydown", "ArrowDown", false],
      ["page", "wheel", undefined, true],
      ["text", "keydown", "a", false],
      ["text", "keydown", "PageDown", true],
      ["text", "keydown", "ArrowDown", true],
      ["text", "keydown", " ", true],
      ["text", "keydown", "End", true]
    ] as const) {
      assert.equal(harness.passes(name, type, key), passes, `${type} ${key} on ${name}`);
    }
    assert.deepEqual(harness.log, ["refused"]);
  });

  test("leaves the spared elements usable, and stops on Escape from anywhere", () => {
    using harness = lockHarness();

    assert.ok(harness.passes("spared", "pointerdown"));
    assert.ok(harness.passes("spared", "click"));
    assert.ok(harness.passes("spared", "keydown", "a"));
    assert.deepEqual(harness.log, []);
    assert.ok(!harness.passes("spared", "keydown", "Escape"));
    assert.deepEqual(harness.log, ["escape"]);
  });

  test("refuses nothing while unlocked or disconnected", () => {
    using harness = lockHarness();

    harness.state.locked = false;
    assert.ok(harness.passes("page", "click"));
    assert.ok(harness.passes("page", "keydown", "Escape"));
    harness.state.locked = true;
    harness.lock.hostDisconnected();
    assert.ok(harness.passes("page", "click"));
    assert.deepEqual(harness.log, []);
  });
});
