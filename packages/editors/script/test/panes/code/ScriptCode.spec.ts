// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ScriptDocument } from "@jolly-pixel/asset.script/client";
import {
  FakeNetwork,
  FakeRoom
} from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import "#src/panes/code/ScriptCode.ts";
import { ScriptCollaboration } from "#src/collaboration/ScriptCollaboration.ts";
import { scriptGrants } from "../../helpers/scriptAccess.ts";

// CONSTANTS
const kSource = "let a = 1;\n";
const kLongSource = "let a = 1;\n".repeat(200);

async function mountCode(
  room: FakeRoom,
  source = kSource
) {
  const script = new ScriptDocument();
  script.load(source);
  const code = document.createElement("jolly-script-code");
  document.body.append(code);
  await code.updateComplete;
  code.attach({
    document: script,
    collaboration: new ScriptCollaboration({
      room: new FakeNetwork().connect("A"),
      document: script
    }),
    language: "plaintext",
    access: scriptGrants(room)
  });
  await code.updateComplete;

  const area = code.renderRoot.querySelector("textarea");
  assert.ok(area);

  return {
    script,
    code,
    textarea: area
  };
}

function typeAtStart(
  textarea: HTMLTextAreaElement,
  text: string
): void {
  textarea.value = text + textarea.value;
  textarea.setSelectionRange(text.length, text.length);
  textarea.dispatchEvent(new InputEvent("input", {
    data: text,
    inputType: "insertText"
  }));
}

describe("ScriptCode", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("a reader's typing leaves the script alone until the role may edit", async() => {
    const room = new FakeRoom({ right: "read" });
    const { script, code, textarea } = await mountCode(room);

    typeAtStart(textarea, "x");
    const asReader = [script.text, textarea.value, textarea.readOnly];
    room.changeRights("write");
    await code.updateComplete;
    typeAtStart(textarea, "x");

    assert.deepEqual(asReader, [kSource, kSource, true]);
    assert.deepEqual([script.text, textarea.readOnly], [`x${kSource}`, false]);
  });

  test("revealPosition puts the caret at a line and column", async() => {
    const room = new FakeRoom({ right: "read" });
    const { code, textarea } = await mountCode(room);

    code.revealPosition({ line: 0, column: 4 });

    assert.deepEqual([textarea.selectionStart, textarea.selectionEnd], [4, 4]);
  });

  test("focusing the source after scrolling keeps the scroll position", async() => {
    const room = new FakeRoom({ right: "write" });
    const { code, textarea } = await mountCode(room, kLongSource);
    const scroller = code.renderRoot.querySelector<HTMLElement>(".scroller");
    assert.ok(scroller);

    scroller.scrollTop = 1000;
    textarea.focus();
    await code.updateComplete;

    assert.equal(scroller.scrollTop, 1000);
  });

  test("focusEditor scrolls the caret into view", async() => {
    const room = new FakeRoom({ right: "write" });
    const { code, textarea } = await mountCode(room, kLongSource);
    const scroller = code.renderRoot.querySelector<HTMLElement>(".scroller");
    assert.ok(scroller);
    const offset = "let a = 1;\n".length * 150;

    textarea.setSelectionRange(offset, offset);
    code.focusEditor();
    await code.updateComplete;

    assert.ok(scroller.scrollTop > 0);
  });
});
