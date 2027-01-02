// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { CodeAssist } from "#src/language/CodeAssist.ts";
import { CodeDiagnostics } from "#src/language/CodeDiagnostics.ts";
import {
  CODE_PREFERENCES,
  type CodePreferences
} from "#src/preferences.ts";
import { mountCode } from "../../helpers/mountCode.ts";

function preferring(
  changed: Partial<CodePreferences>
): CodePreferences {
  return {
    ...CODE_PREFERENCES.defaults,
    ...changed
  };
}

describe("ScriptCode preferences", () => {
  test("another line height keeps the first visible line and moves every overlay", async(context) => {
    const { code, drawn, scroller } = await mountCode(context, "let a = 1;\n".repeat(200));
    scroller.scrollTop = 1000;
    scroller.dispatchEvent(new Event("scroll"));

    code.preferences = preferring({ fontSize: 20 });
    await code.updateComplete;

    assert.equal(code.style.getPropertyValue("--script-line-height"), "31px");
    assert.deepEqual([scroller.scrollTop, code.codeScroll.line], [50 * 31, 50]);
    assert.equal((await drawn(".line"))[0][0], `${41 * 31}px`);
  });

  test("the display options draw or hide their own layer", async(context) => {
    const { code, drawn } = await mountCode(context, "if (a) {\n    b();\n\n    c();\n}");
    const layers = [".number", ".active-line", ".guides", ".whitespace", ".ruler"];
    async function counts(): Promise<number[]> {
      await drawn(".line");

      return layers.map((layer) => code.renderRoot.querySelectorAll(layer).length);
    }

    assert.deepEqual(await counts(), [5, 1, 0, 0, 0]);

    code.preferences = preferring({
      lineNumbers: false,
      activeLine: false,
      indentGuides: true,
      whitespace: true,
      ruler: "80"
    });
    assert.deepEqual(await counts(), [0, 0, 3, 5, 1]);
    assert.deepEqual(await drawn(".guides"), [
      ["20px", "", "4ch"],
      ["40px", "", "4ch"],
      ["60px", "", "4ch"]
    ]);
  });

  test("problems show as asked, with their message at the end of the line", async(context) => {
    const { code, drawn } = await mountCode(context, "abc\nde");
    const diagnostics = new CodeDiagnostics();
    code.assist({ diagnostics } as CodeAssist);
    diagnostics.replace("types", [
      { start: 0, length: 3, severity: "error", message: "Bad.\nReally.", code: null },
      { start: 4, length: 2, severity: "warning", message: "Unused.", code: null }
    ]);
    assert.deepEqual(await drawn(".line-problem"), []);

    code.preferences = preferring({ problemMessages: true });
    assert.deepEqual(await drawn(".line-problem"), [["0px", "6ch", "Bad."], ["20px", "5ch", "Unused."]]);

    code.preferences = preferring({ problems: "errors", problemMessages: true });
    assert.equal((await drawn(".squiggle, .line-problem")).length, 2);

    code.preferences = preferring({ problems: "none" });
    assert.deepEqual(await drawn(".squiggle, .number.error"), []);
  });

  test("brackets stay alone when pairs are off", async(context) => {
    const { code, script, textarea } = await mountCode(context, "");
    code.preferences = preferring({ closePairs: false });
    const typed = new InputEvent("beforeinput", {
      cancelable: true,
      data: "(",
      inputType: "insertText"
    });
    textarea.dispatchEvent(typed);

    assert.deepEqual([script.text, typed.defaultPrevented], ["", false]);
  });
});
