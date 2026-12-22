// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  contextMenuKeyAction,
  type ContextMenuKeyItem
} from "../../../src/containers/context-menu/contextMenuKeys.ts";

// CONSTANTS
const kMiddleDisabled = items("item", "disabled", "item");

function items(
  ...kinds: ("item" | "disabled" | "submenu" | "disabled submenu")[]
): ContextMenuKeyItem[] {
  return kinds.map((kind) => {
    return {
      enabled: !kind.startsWith("disabled"),
      submenu: kind.endsWith("submenu")
    };
  });
}

describe("ContextMenu.contextMenuKeyAction", () => {
  const outer = items("disabled", "item", "item", "disabled");
  const submenus = items("item", "disabled submenu", "submenu");
  const cases: [
    title: string,
    rows: ContextMenuKeyItem[],
    steps: [key: string, from: number, kind: string, index?: number][]
  ][] = [
    ["arrows skip disabled items and wrap", kMiddleDisabled, [
      ["ArrowDown", 0, "focus", 2],
      ["ArrowDown", 2, "focus", 0],
      ["ArrowUp", 0, "focus", 2]
    ]],
    ["an arrow with nothing focused starts at the matching end", kMiddleDisabled, [
      ["ArrowDown", -1, "focus", 0],
      ["ArrowUp", -1, "focus", 2]
    ]],
    ["Home and End reach the outer enabled items", outer, [
      ["Home", 2, "focus", 1],
      ["End", 1, "focus", 2]
    ]],
    ["Enter and Space activate only an enabled focused item", kMiddleDisabled, [
      ["Enter", 2, "activate", 2],
      [" ", 0, "activate", 0],
      ["Enter", 1, "none"],
      ["Enter", -1, "none"]
    ]],
    ["ArrowRight, Enter and Space open an enabled submenu item", submenus, [
      ["ArrowRight", 2, "open", 2],
      ["Enter", 2, "open", 2],
      [" ", 2, "open", 2],
      ["ArrowRight", 1, "none"],
      ["ArrowRight", 0, "none"]
    ]],
    ["Tab closes the menu", kMiddleDisabled, [["Tab", 0, "close"]]],
    ["a menu with every item disabled goes nowhere", items("disabled"), [["ArrowDown", -1, "none"]]]
  ];
  for (const [title, rows, steps] of cases) {
    test(title, () => {
      for (const [key, from, kind, index] of steps) {
        assert.deepEqual(
          contextMenuKeyAction(key, rows, from, false),
          index === undefined ? { kind } : { kind, index },
          `${key} from ${from}`
        );
      }
    });
  }

  test("ArrowLeft goes back only from a nested menu", () => {
    assert.deepEqual(contextMenuKeyAction("ArrowLeft", kMiddleDisabled, 0, true), { kind: "back" });
    assert.deepEqual(contextMenuKeyAction("ArrowLeft", kMiddleDisabled, 0, false), { kind: "none" });
  });
});
