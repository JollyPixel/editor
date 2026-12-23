// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { isEditableTarget } from "../../../src/index.ts";
import { createConnectedKeyboardFixture } from "./Keyboard.fixture.ts";
import { createElement } from "../../helpers/dom.ts";

function createGuardedFixture() {
  const fixture = createConnectedKeyboardFixture();
  const listeners = new Set<() => void>();
  const guard = {
    blocks: mock.fn(() => false),
    onEngage: mock.fn((listener: () => void) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    })
  };

  return {
    ...fixture,
    guard,
    listeners,
    dispose: fixture.keyboard.addGuard(guard)
  };
}

describe("Controls.Keyboard guards", () => {
  test("a blocking guard drops keydown and keypress but never keyup", () => {
    const { keyboard, dispatch, guard, release } = createGuardedFixture();
    const emitted: string[] = [];
    keyboard.on("down", () => emitted.push("down"));
    keyboard.on("up", () => emitted.push("up"));

    const allowed = dispatch("keydown", { code: "KeyW" });
    assert.deepEqual(guard.blocks.mock.calls[0].arguments, [allowed]);
    guard.blocks.mock.mockImplementation(() => true);
    dispatch("keydown", { code: "Escape" });
    dispatch("keypress", { key: "a" });
    release("KeyW");
    keyboard.update();

    assert.deepEqual(emitted, ["down", "up"]);
    assert.equal(keyboard.wasJustPressed("Escape"), false);
    assert.equal(keyboard.wasJustReleased("KeyW"), true);
    assert.equal(keyboard.char, "");
  });

  test("engaging a guard releases held keys, until its disposer removes it", () => {
    const { keyboard, guard, listeners, dispose, press } = createGuardedFixture();
    keyboard.addGuard(guard);
    assert.equal(guard.onEngage.mock.callCount(), 1);

    press({ code: "KeyW" });
    keyboard.update();
    listeners.forEach((listener) => listener());
    keyboard.update();
    assert.equal(keyboard.isDown("KeyW"), false);
    assert.equal(keyboard.wasJustReleased("KeyW"), true);

    guard.blocks.mock.mockImplementation(() => true);

    dispose();
    dispose();
    press({ code: "KeyA" });

    assert.equal(keyboard.isDown("KeyA"), true);
    assert.equal(listeners.size, 0);
  });

  test("suspend() releases held keys and ignores new ones until every release", () => {
    const { keyboard, press } = createConnectedKeyboardFixture();
    press({ code: "KeyW" });
    keyboard.update();
    keyboard.bind("KeyA", () => assert.fail("bound while suspended"));

    const releaseFirst = keyboard.suspend();
    const releaseSecond = keyboard.suspend();
    press({ code: "KeyA" });
    keyboard.update();
    assert.equal(keyboard.wasJustReleased("KeyW"), true);
    assert.equal(keyboard.isDown("ANY"), false);

    releaseFirst();
    releaseFirst();
    assert.equal(keyboard.suspended, true);
    releaseSecond();
    press({ code: "KeyS" });
    assert.equal(keyboard.suspended, false);
    assert.equal(keyboard.isDown("KeyS"), true);
  });

  test("an editable target only lets keyup through", () => {
    const { keyboard, dispatch, press } = createConnectedKeyboardFixture();
    const target = createElement("input");
    press({ code: "KeyW", target: createElement("div") });
    assert.equal(keyboard.isDown("KeyW"), true);

    press({ code: "KeyA", target });
    dispatch("keypress", { key: "a", target });
    dispatch("keyup", { code: "KeyW", target });
    keyboard.update();

    assert.equal(keyboard.isDown("ANY"), false);
    assert.equal(keyboard.char, "");
  });
});

describe("Controls.isEditableTarget", () => {
  const input = createElement("input");
  const div = createElement("div");
  const cases: Array<[string, Parameters<typeof isEditableTarget>[0], boolean]> = [
    ["an input anywhere in the composed path", { target: div, composedPath: () => [div, input] }, true],
    ["a composed path without one, whatever the target", { target: input, composedPath: () => [div] }, false],
    ["a contenteditable element", { composedPath: () => [{ isContentEditable: true }] }, true],
    ["a textarea target without a composed path", { target: createElement("textarea") }, true],
    ["a plain element", { target: div }, false],
    ["an input without a type", { target: { tagName: "INPUT" } }, true],
    ["a search input", { target: createElement("input", "search") }, true],
    ["a range input", { target: createElement("input", "range") }, false],
    ["an object that is not an element", { target: {} }, false],
    ["a missing target", {}, false],
    ["a null target", { target: null }, false],
    ["a string target", { target: "input" }, false]
  ];
  for (const [name, event, expected] of cases) {
    test(`is ${expected} for ${name}`, () => {
      assert.equal(isEditableTarget(event), expected);
    });
  }
});
