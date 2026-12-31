// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  KeyboardController,
  type KeyInput,
  type KeyState
} from "#src/element/KeyboardController.ts";
import { createControllerHost } from "../helpers/controllerHost.ts";

function press(
  chord: string,
  overrides: Partial<KeyState> = {},
  hasConsole = true
) {
  const acted: string[] = [];
  const controller = new KeyboardController(createControllerHost(), {
    state: () => {
      return {
        highlight: -1,
        itemCount: 0,
        browsingHistory: false,
        inlineCompletion: false,
        hasText: false,
        hasHistory: false,
        highlightRuns: false,
        ...overrides
      };
    },
    act: (action) => acted.push(action),
    toggle: () => {
      acted.push("toggle");

      return hasConsole;
    }
  });
  const modifiers = chord.split("+");
  const event: KeyInput = {
    key: modifiers.pop() ?? "",
    ctrlKey: modifiers.includes("Ctrl"),
    metaKey: modifiers.includes("Meta"),
    altKey: modifiers.includes("Alt"),
    shiftKey: modifiers.includes("Shift"),
    isComposing: modifiers.includes("Composing"),
    preventDefault: () => acted.push("claimed"),
    stopPropagation: () => acted.push("stopped")
  };

  return {
    controller,
    event,
    acted
  };
}

test("the window toggles on Ctrl+K and Cmd+K only, keeping the key once a console is bound", () => {
  const cases: [string, boolean, string[]][] = [
    ["Ctrl+k", true, ["toggle", "claimed", "stopped"]],
    ["Meta+k", true, ["toggle", "claimed", "stopped"]],
    ["Ctrl+k", false, ["toggle"]],
    ["k", true, []],
    ["Ctrl+Shift+K", true, []],
    ["Ctrl+Alt+k", true, []],
    ["Ctrl+j", true, []]
  ];
  for (const [chord, hasConsole, expected] of cases) {
    const { controller, event, acted } = press(chord, {}, hasConsole);
    controller.onWindowKeyDown(event);

    assert.deepEqual(acted, expected, chord);
  }
});

test("a prompt key resolves to one action and is claimed, or is left alone", () => {
  const cases: [string, Partial<KeyState>, string | null][] = [
    ["Escape", {}, "close"],
    ["Enter", { itemCount: 2 }, "submit"],
    ["Enter", { itemCount: 2, highlight: 0 }, "accept"],
    ["Shift+Enter", {}, null],
    ["Tab", {}, "complete"],
    ["Shift+Tab", {}, null],
    ["ArrowUp", { itemCount: 2 }, "history-previous"],
    ["ArrowUp", { itemCount: 3, highlight: 0 }, "highlight-previous"],
    ["ArrowUp", { itemCount: 3, highlight: 0, browsingHistory: true }, "history-previous"],
    ["ArrowDown", { itemCount: 2 }, "highlight-next"],
    ["ArrowDown", { itemCount: 2, browsingHistory: true }, "history-next"],
    ["ArrowDown", {}, null],
    ["ArrowRight", { itemCount: 1, inlineCompletion: true }, "complete"],
    ["ArrowRight", { itemCount: 1 }, null],
    ["Shift+ArrowRight", { itemCount: 1, inlineCompletion: true }, null],
    ["Ctrl+Enter", {}, null],
    ["Meta+Enter", {}, null],
    ["Alt+Enter", {}, null],
    ["Composing+Enter", {}, null],
    ["a", {}, null]
  ];
  for (const [chord, state, expected] of cases) {
    const { controller, event, acted } = press(chord, state);
    controller.onKeyDown(event);

    assert.deepEqual(
      acted,
      expected === null ? [] : ["claimed", expected],
      `${chord} ${JSON.stringify(state)}`
    );
  }
});

test("hints follow what the keys would do", () => {
  const cases: [Partial<KeyState>, string][] = [
    [{}, "Esc close"],
    [{ hasHistory: true }, "↑↓ history, Esc close"],
    [{ itemCount: 5, hasHistory: true }, "↑↓ navigate, Esc close"],
    [{ itemCount: 2, hasText: true }, "↑↓ navigate, ↵ run, Tab complete, Esc close"],
    [{ itemCount: 2, highlight: 0 }, "↑↓ navigate, ↵ insert, Esc close"],
    [{ itemCount: 2, highlight: 1, highlightRuns: true }, "↑↓ navigate, ↵ run, Esc close"],
    [{ hasText: true, inlineCompletion: true }, "↵ run, Tab complete, Esc close"]
  ];
  for (const [state, expected] of cases) {
    const { hints } = press("a", state).controller;

    assert.equal(hints.map(({ keys, action }) => `${keys} ${action}`).join(", "), expected);
  }
});
