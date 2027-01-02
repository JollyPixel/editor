// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { KeyBindingSettings } from "@jolly-pixel/controls";

// Import Internal Dependencies
import { CODE_KEY_BINDINGS } from "#src/keybindings/codeActions.ts";
import {
  mountCode,
  type MountCodeOptions
} from "../../../helpers/mountCode.ts";

async function mountSearch(
  context: TestContext,
  source: string,
  options?: MountCodeOptions
) {
  Object.assign(document, { execCommand: () => false });
  const mounted = await mountCode(context, source, options);
  const { code, textarea } = mounted;
  context.after(code.bindShortcuts(new KeyBindingSettings({ defaults: CODE_KEY_BINDINGS })));
  textarea.focus();

  function input(
    name: string
  ): HTMLInputElement | null {
    return code.renderRoot.querySelector(`input[name=${name}]`);
  }

  return {
    ...mounted,
    input,
    press: async(
      target: EventTarget | null,
      init: KeyboardEventInit
    ) => {
      const event = new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        composed: true,
        ...init
      });
      target?.dispatchEvent(event);
      await code.updateComplete;
      await code.updateComplete;

      return event.defaultPrevented;
    },
    fill: async(
      name: string,
      value: string
    ) => {
      const field = input(name);
      assert.ok(field);
      field.value = value;
      field.dispatchEvent(new InputEvent("input", { bubbles: true }));
      await code.updateComplete;
    },
    click: async(
      name: string
    ) => {
      const button = Array.from(code.renderRoot.querySelectorAll("jolly-button"))
        .find(({ label, textContent }) => [label, textContent].includes(name));
      assert.ok(button, name);
      button.dispatchEvent(new MouseEvent("click"));
      await code.updateComplete;
    },
    status: () => code.renderRoot.querySelector(".bar-status")?.textContent,
    selected: () => [textarea.selectionStart, textarea.selectionEnd]
  };
}

describe("searching the code", () => {
  test("finds as the text is typed, and Enter walks the matches round", async(context) => {
    const { drawn, fill, input, press, selected, status, textarea } = await mountSearch(
      context,
      "one two\nOne three\nones"
    );

    assert.equal(await press(textarea, { key: "f", ctrlKey: true }), true);
    await fill("find", "one");
    assert.deepEqual([status(), selected()], ["1 of 3", [0, 3]]);
    assert.deepEqual(await drawn(".match"), [
      ["0px", "0ch", "3ch"],
      ["20px", "0ch", "3ch"],
      ["40px", "0ch", "3ch"]
    ]);

    const steps = [[false, 8], [false, 18], [false, 0], [true, 18]] as const;
    for (const [shiftKey, start] of steps) {
      await press(input("find"), { key: "Enter", shiftKey });
      assert.equal(selected()[0], start);
    }

    await fill("find", "nothing");
    assert.equal(status(), "No results");
  });

  test("replaces one match, then all of them, and undo brings them back", async(context) => {
    const { click, fill, press, script, status, textarea } = await mountSearch(context, "a b a b a");

    await press(textarea, { key: "h", ctrlKey: true });
    await fill("find", "a");
    await fill("replacement", "aa");
    await click("Replace");
    assert.deepEqual([script.text, status()], ["aa b a b a", "3 of 4"]);

    await click("All");
    assert.equal(script.text, "aaaa b aa b aa");
    script.undo();
    assert.equal(script.text, "a b a b a");
  });

  test("a reader can search but not replace", async(context) => {
    const { input, press, textarea } = await mountSearch(context, "a", { right: "read" });

    await press(textarea, { key: "h", ctrlKey: true });
    assert.deepEqual([input("find") === null, input("replacement")], [false, null]);
  });

  test("goes to a line and column, and Escape closes either bar", async(context) => {
    const { fill, input, press, selected, textarea } = await mountSearch(context, "ab\ncd\nef");

    await press(textarea, { key: "g", ctrlKey: true });
    await fill("line", "nope");
    await press(input("line"), { key: "Enter" });
    assert.ok(input("line"));
    await fill("line", "2:2");
    await press(input("line"), { key: "Enter" });
    assert.deepEqual([selected(), input("line")], [[4, 4], null]);

    await press(textarea, { key: "f", ctrlKey: true });
    await press(textarea, { key: "g", ctrlKey: true });
    assert.equal(input("find"), null);
    await press(textarea, { key: "Escape" });
    assert.equal(input("line"), null);
  });

  test("line shortcuts edit the focused code only, and Escape lets Tab leave it", async(context) => {
    const { code, press, script, textarea } = await mountSearch(
      context,
      "a\nb",
      { language: "typescript" }
    );

    assert.equal(await press(textarea, { key: "/", code: "Slash", ctrlKey: true }), true);
    assert.equal(await press(textarea, { key: "ArrowDown", code: "ArrowDown", altKey: true }), true);
    assert.equal(script.text, "b\n// a");

    textarea.blur();
    assert.equal(await press(document.body, { key: "d", ctrlKey: true }), false);
    assert.equal(await press(document.body, { key: "f", ctrlKey: true }), true);

    textarea.focus();
    await press(textarea, { key: "Escape" });
    await press(textarea, { key: "Escape" });
    assert.equal(await press(textarea, { key: "Shift", shiftKey: true }), false);
    assert.equal(await press(textarea, { key: "Tab", shiftKey: true }), false);
    await press(textarea, { key: "ArrowLeft" });
    assert.equal(await press(textarea, { key: "Tab" }), true);

    await press(textarea, { key: "Escape" });
    await press(textarea, { key: "d", code: "KeyD", ctrlKey: true });
    assert.equal(await press(textarea, { key: "Tab" }), true);
    await press(textarea, { key: "Escape" });
    textarea.dispatchEvent(new PointerEvent("pointerdown"));
    assert.equal(await press(textarea, { key: "Tab" }), true);

    code.hidden = true;
    assert.equal(await press(document.body, { key: "f", ctrlKey: true }), false);
  });
});
