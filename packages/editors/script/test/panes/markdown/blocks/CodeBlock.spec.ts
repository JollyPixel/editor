// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CodeBlock } from "#src/panes/markdown/blocks/CodeBlock.ts";

function codeBlock(
  source: string,
  text: string
): CodeBlock {
  const element = document.createElement("pre");
  const code = document.createElement("code");
  code.textContent = text;
  element.append(code);
  const block = new CodeBlock(element);
  block.enableEditing(source);

  return block;
}

describe("CodeBlock", () => {
  test("writes an edited block in its own fence", () => {
    const fence = "~~~~ts title\nconst a = 1;\n~~~~";
    const block = codeBlock(fence, "const a = 1;\n");

    assert.equal(block.markdown(fence), fence);
    assert.equal(block.markdown(), "```ts title\nconst a = 1;\n```");
  });

  test("widens a fence around code that holds one", () => {
    assert.equal(
      codeBlock("", "```\ninner\n```\n").markdown(),
      "````\n```\ninner\n```\n````"
    );
  });

  test("reads the info of its fence, and none from indented code", () => {
    assert.equal(codeBlock("~~~ts title\na\n~~~", "a\n").info, "ts title");
    assert.equal(codeBlock("    a", "a\n").info, "");
  });

  test("its language field renames the language and keeps the rest of the info", () => {
    const block = codeBlock("```ts title\na\n```", "a\n");
    const field = block.element.querySelector("input");
    assert.ok(field !== null);

    field.value = "js";
    field.dispatchEvent(new Event("input", { bubbles: true }));

    assert.equal(block.markdown(), "```js title\na\n```");
  });

  test("writes and gathers the text typed around its code element", () => {
    const block = codeBlock("```\na\n```", "a\n");
    const code = block.element.querySelector("code");
    code?.before("first\n");
    code?.after("b");

    assert.equal(block.scattered, true);
    assert.equal(block.text, "first\na\nb");

    block.gather();

    assert.equal(block.scattered, false);
    assert.equal(block.text, "first\na\nb");
    assert.equal(code?.textContent, "first\na\nb\n");
    assert.equal(block.element.querySelectorAll("input").length, 1);
  });

  test("gets its code element back when the browser removed it", () => {
    const block = codeBlock("```\na\n```", "a\n");
    block.element.querySelector("code")?.replaceWith("typed");

    block.gather();

    assert.equal(block.element.querySelector("code")?.textContent, "typed\n");
    assert.equal(block.markdown(), "```\ntyped\n```");
  });
});
