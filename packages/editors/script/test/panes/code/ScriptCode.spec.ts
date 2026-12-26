// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ScriptDocument } from "@jolly-pixel/asset.script/client";
import {
  RoomGrants,
  type Right
} from "@jolly-pixel/network/client";
import {
  FakeNetwork,
  FakeRoom
} from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { SCRIPT_CAPABILITY_TABLE } from "#src/access/ScriptAccess.ts";
import { ScriptCollaboration } from "#src/collaboration/ScriptCollaboration.ts";
import type { CodeAssist } from "#src/language/CodeAssist.ts";
import { CodeDiagnostics } from "#src/language/CodeDiagnostics.ts";
import { CODE_SCROLL_EVENT } from "#src/panes/code/ScriptCode.ts";
import { ScriptCaret } from "#src/text/ScriptCaret.ts";
import { FakePendingChanges } from "../../helpers/pendingChanges.ts";

// CONSTANTS
const kLine = "let a = 1;\n";

async function mountCode(
  context: TestContext,
  source: string,
  right: Right = "write"
) {
  const script = new ScriptDocument();
  script.load(source);
  const room = new FakeRoom({ right });
  const network = new FakeNetwork();
  const [collaboration, bob] = ["A", "B"].map((clientId) => new ScriptCollaboration({
    room: network.connect(clientId),
    document: script,
    pendingChanges: new FakePendingChanges()
  }));
  const code = document.createElement("jolly-script-code");
  document.body.append(code);
  context.after(() => code.remove());
  await code.updateComplete;
  code.attach({
    document: script,
    collaboration,
    language: "plaintext",
    access: new RoomGrants(room, SCRIPT_CAPABILITY_TABLE)
  });
  await code.updateComplete;

  const textarea = code.renderRoot.querySelector("textarea");
  const scroller = code.renderRoot.querySelector<HTMLElement>(".scroller");
  assert.ok(textarea && scroller);

  return {
    bob,
    code,
    room,
    script,
    scroller,
    textarea,
    drawn: async(selector: string) => {
      await new Promise(requestAnimationFrame);
      await code.updateComplete;

      return Array.from(
        code.renderRoot.querySelectorAll<HTMLElement>(selector),
        ({ style, textContent }) => [style.top, style.left, style.width || textContent]
      );
    }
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
  test("a reader's typing leaves the script alone until the role may edit", async(context) => {
    const { room, script, code, textarea } = await mountCode(context, kLine, "read");

    typeAtStart(textarea, "x");
    assert.deepEqual([script.text, textarea.value, textarea.readOnly], [kLine, kLine, true]);

    room.changeRights("write");
    await code.updateComplete;
    typeAtStart(textarea, "x");
    assert.deepEqual([script.text, textarea.readOnly], [`x${kLine}`, false]);
  });

  test("keys and typed pairs edit the script, and the others stay native", async(context) => {
    const { script, textarea } = await mountCode(context, "");
    function key(
      init: KeyboardEventInit
    ): Event {
      return new KeyboardEvent("keydown", { cancelable: true, ...init });
    }
    function input(
      inputType: string,
      init: InputEventInit = {}
    ): Event {
      return new InputEvent("beforeinput", { cancelable: true, inputType, ...init });
    }
    const steps: [Event, string, boolean][] = [
      [key({ key: "Tab" }), "  ", true],
      [key({ key: "Enter" }), "  \n  ", true],
      [key({ key: "Tab", shiftKey: true }), "  \n", true],
      [key({ key: "z", ctrlKey: true }), "", true],
      [input("historyRedo"), "  \n", true],
      [input("insertText", { data: "(" }), "  \n()", true],
      [input("deleteContentBackward"), "  \n", true],
      [input("insertText", { data: "a" }), "  \n", false],
      [input("insertText", { data: "(", isComposing: true }), "  \n", false],
      [key({ key: " ", code: "Space", ctrlKey: true }), "  \n", true],
      [input("insertFromPaste"), "  \n", false],
      [key({ key: "Tab", altKey: true }), "  \n", false]
    ];
    for (const [index, [event, text, handled]] of steps.entries()) {
      textarea.dispatchEvent(event);
      assert.deepEqual([script.text, event.defaultPrevented], [text, handled], `step ${index}`);
    }
  });

  test("draws the caret and selection of a peer, and underlines the diagnostics", async(context) => {
    const { bob, code, drawn } = await mountCode(context, "z\nabc\nde\nf");
    const diagnostics = new CodeDiagnostics();
    const unassist = code.assist({ diagnostics } as CodeAssist);

    bob.publish(new ScriptCaret(3, 7));
    diagnostics.replace("types", [
      { start: 4, length: 3, severity: "error", message: "", code: null }
    ]);
    assert.deepEqual(await drawn(".selection"), [["20px", "1ch", "3ch"], ["40px", "0ch", "1ch"]]);
    const name = bob.peers.find(({ self }) => self)?.displayName;
    assert.deepEqual(await drawn(".caret"), [["40px", "1ch", name]]);
    assert.deepEqual(await drawn(".squiggle.error"), [["20px", "2ch", "c"], ["40px", "0ch", "d"]]);

    unassist();
    bob.publish(null);
    assert.deepEqual([await drawn(".squiggle"), await drawn(".selection, .caret")], [[], []]);
  });

  test("revealPosition puts the caret at a line and column, where the peers see it", async(context) => {
    const { bob, code, textarea } = await mountCode(context, kLine);

    document.dispatchEvent(new Event("selectionchange"));
    assert.equal(bob.carets.length, 0);

    code.revealPosition({ line: 0, column: 4 });
    document.dispatchEvent(new Event("selectionchange"));
    assert.deepEqual([textarea.selectionStart, textarea.selectionEnd], [4, 4]);
    assert.deepEqual(bob.carets.map(({ caret }) => caret.toJSON()), [{ anchor: 4, head: 4 }]);
  });

  test("scrolls to the caret or to a peer when asked, not when the source gets the focus", async(context) => {
    const { bob, code, drawn, scroller, textarea } = await mountCode(context, kLine.repeat(200));

    scroller.scrollTop = 1000;
    textarea.focus();
    await code.updateComplete;
    assert.equal(scroller.scrollTop, 1000);

    code.showPeer("nobody");
    await code.updateComplete;
    assert.equal(scroller.scrollTop, 0);

    bob.publish(ScriptCaret.collapsed(kLine.length * 150));
    code.showPeer("B");
    await code.updateComplete;
    assert.equal(scroller.scrollTop, 3028);

    bob.publish(new ScriptCaret(0, kLine.length * 150));
    scroller.dispatchEvent(new Event("scroll"));
    assert.deepEqual((await drawn(".selection")).map(([top]) => top).slice(0, 2), ["2860px", "2880px"]);
  });

  test("announces each new scroll position by whole lines, and adopts one", async(context) => {
    const { code, scroller } = await mountCode(context, kLine.repeat(200));
    let announced = 0;
    code.addEventListener(CODE_SCROLL_EVENT, () => announced++);

    for (const top of [1000, 1004]) {
      scroller.scrollTop = top;
      scroller.dispatchEvent(new Event("scroll"));
    }
    assert.deepEqual([announced, code.codeScroll], [1, { line: 50, column: 0 }]);

    code.adoptScroll({ line: 30, column: 0 });
    await code.updateComplete;
    assert.deepEqual([scroller.scrollTop, code.codeScroll.line], [600, 30]);
  });
});
