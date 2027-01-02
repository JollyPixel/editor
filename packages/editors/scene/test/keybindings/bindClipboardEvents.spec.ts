// Import Node.js Dependencies
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { bindClipboardEvents } from "#src/keybindings/bindClipboardEvents.ts";

function setup(
  t: TestContext
) {
  const pasted: string[] = [];
  const clip = { text: "nodes" as string | null };
  const input = document.createElement("input");
  const canvas = document.createElement("canvas");
  document.body.append(input, canvas);
  const unbind = bindClipboardEvents(window, {
    copy: () => clip.text,
    paste: (text) => {
      pasted.push(text);

      return text === "nodes";
    }
  });
  t.after(() => {
    unbind();
    input.remove();
    canvas.remove();
  });

  return {
    pasted,
    clip,
    input,
    canvas,
    unbind,
    fire(
      type: "copy" | "paste",
      target: HTMLElement,
      held = ""
    ) {
      const data = { text: held };
      const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
      Object.assign(event, {
        clipboardData: {
          getData: () => data.text,
          setData: (_type: string, text: string) => {
            data.text = text;
          }
        }
      });
      target.dispatchEvent(event);

      return [data.text, event.defaultPrevented];
    }
  };
}

test("copies and pastes from anywhere on the page", (t) => {
  const { fire, canvas, clip, pasted } = setup(t);

  assert.deepEqual(fire("copy", canvas), ["nodes", true]);
  assert.deepEqual(fire("paste", canvas, "nodes"), ["nodes", true]);
  assert.deepEqual(fire("paste", canvas, "hello"), ["hello", false]);
  assert.deepEqual(pasted, ["nodes", "hello"]);

  clip.text = null;
  assert.deepEqual(fire("copy", canvas), ["", false]);
});

test("leaves text fields, and everything once unbound, to the browser", (t) => {
  const { fire, canvas, input, pasted, unbind } = setup(t);

  assert.deepEqual(fire("copy", input), ["", false]);
  assert.deepEqual(fire("paste", input, "nodes"), ["nodes", false]);

  unbind();
  assert.deepEqual(fire("copy", canvas), ["", false]);
  assert.deepEqual(pasted, []);
});
