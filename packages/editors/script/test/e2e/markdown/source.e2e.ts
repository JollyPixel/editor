// Import Internal Dependencies
import {
  SAMPLE_DOCUMENT,
  caretAt,
  edited,
  expect,
  mountEditable,
  paste,
  remoteEdit,
  test
} from "./fixtures.ts";

// CONSTANTS
const kTable = "| a | b |\n| --- | --- |\n| 1 | 2 |";

test("code is edited in place, with its language, and colored again once left", async({ page }) => {
  const view = await mountEditable(page, SAMPLE_DOCUMENT);

  await caretAt(page, view.locator("pre code"), "End");
  await expect(view.getByRole("button", { name: "Bold (Ctrl+B)" })).toBeDisabled();
  await page.keyboard.press("Enter");
  await page.keyboard.type("return *x*;");
  await expect.poll(() => edited(page)).toContain("```ts\nconst x = 1;\nreturn *x*;\n```");

  await view.locator("p", { hasText: "Second paragraph." }).click();
  await expect(view.locator("pre .token-keyword", { hasText: "return" })).toBeVisible();

  await view.getByRole("textbox", { name: "Code language" }).fill("js");
  await expect.poll(() => edited(page)).toContain("```js\nconst x = 1;\nreturn *x*;\n```");
});

test("text typed past the end of a code block joins the code", async({ page }) => {
  const view = await mountEditable(page, "```ts\na\n```\n\nAfter.");

  await caretAt(page, view.locator("pre code"), "End");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("b");
  await page.keyboard.press("Enter");
  await page.keyboard.type("c");

  await expect.poll(() => edited(page)).toBe("```ts\na\nb\nc\n```\n\nAfter.");
});

test("a fence typed on the last line leaves a line below it", async({ page }) => {
  const view = await mountEditable(page, "");

  await view.locator("article").click();
  await page.keyboard.type("```ts");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("Below.");

  await expect.poll(() => edited(page)).toBe("```ts\n```\n\nBelow.");
});

test("Backspace removes a blank first line of code", async({ page }) => {
  const view = await mountEditable(page, "```\n\na\n```\n\nAfter.");

  await view.locator("pre code").click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");

  await expect.poll(() => edited(page)).toBe("```\na\n```\n\nAfter.");
});

test("Backspace on an empty line below code goes back into the code", async({ page }) => {
  const view = await mountEditable(page, "```ts\na\n```\n\nAfter.");

  await caretAt(page, view.locator("p", { hasText: "After." }), "Home");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("b");

  await expect.poll(() => edited(page)).toBe("```ts\nab\n```\n\nAfter.");
});

for (const [name, block] of [["code", "```ts\na\n```"], ["a table", kTable]]) {
  test(`deleting a character or a word keeps ${name} and the text beside it apart`, async({ page }) => {
    const source = `Before.\n\n${block}\n\nAfter.`;
    const view = await mountEditable(page, source);

    for (const key of ["Backspace", "Control+Backspace"]) {
      await caretAt(page, view.locator("p", { hasText: "After." }), "Home");
      await page.keyboard.press(key);
      expect(await edited(page), key).toBe(source);
    }
    for (const key of ["Delete", "Control+Delete"]) {
      await caretAt(page, view.locator("p", { hasText: "Before." }), "End");
      await page.keyboard.press(key);
      expect(await edited(page), key).toBe(source);
    }
  });
}

test("code pasted into a block is colored once left", async({ page }) => {
  const view = await mountEditable(page, "Before.\n\n```ts\na\n```");

  await caretAt(page, view.locator("pre code"), "End");
  await paste(view, "\nreturn 1;");
  await view.locator("p", { hasText: "Before." }).click();

  await expect(view.locator("pre .token-keyword", { hasText: "return" })).toBeVisible();
});

test("a peer's edit elsewhere leaves a source just opened in place", async({ page }) => {
  const view = await mountEditable(page, `Before.\n\n${kTable}\n\nAfter.`);

  await view.locator("td").first().click();
  await view.getByRole("button", { name: "Edit source" }).click();
  await remoteEdit(page, `Earlier.\n\n${kTable}\n\nAfter.`);

  await expect(view.locator("p").first()).toHaveText("Earlier.");
  await expect(view.getByRole("textbox", { name: "Markdown source" })).toBeFocused();
});

test("Escape leaves a field for the block that holds it", async({ page }) => {
  const view = await mountEditable(page, `Before.\n\n${kTable}\n\n\`\`\`ts\na\n\`\`\``);

  await view.getByRole("textbox", { name: "Code language" }).click();
  await page.keyboard.press("Escape");
  await page.keyboard.type("b");
  await expect.poll(() => edited(page)).toBe(`Before.\n\n${kTable}\n\n\`\`\`ts\nba\n\`\`\``);

  await view.locator("td").first().click();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(view.getByRole("button", { name: "Edit source" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(view.getByRole("textbox", { name: "Markdown source" })).toBeFocused();
});

test("a table is selected as a whole, and edited as Markdown source", async({ page }) => {
  const view = await mountEditable(page, `Before.\n\n${kTable}\n\nAfter.`);
  const source = view.getByRole("textbox", { name: "Markdown source" });

  await expect(view.getByRole("button", { name: "Edit source" })).toBeHidden();
  await view.locator("td").first().click();
  await view.getByRole("button", { name: "Edit source" }).click();
  await expect(source).toHaveValue(kTable);
  await source.press("Control+End");
  await page.keyboard.type("\n| 3 | 4 |");
  await expect.poll(() => edited(page)).toBe(`Before.\n\n${kTable}\n| 3 | 4 |\n\nAfter.`);
  await remoteEdit(page, (await edited(page)).replace("Before", "Earlier"));
  await expect(source).toBeFocused();

  await view.locator("p", { hasText: "After." }).click();
  await expect(source).toHaveCount(0);
  await expect(view.locator("td")).toHaveCount(4);

  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect.poll(() => edited(page)).toContain("| 3 | 4 |");
  await page.keyboard.press("Backspace");
  await expect.poll(() => edited(page)).toBe("Earlier.\n\nAfter.");
});

test("a list holding a code block opens as Markdown source", async({ page }) => {
  const list = "- one\n\n  ```ts\n  const x = 1;\n  ```\n- two";
  const view = await mountEditable(page, list);

  await view.locator("li", { hasText: "two" }).click();
  await page.keyboard.press("Enter");
  const source = view.getByRole("textbox", { name: "Markdown source" });
  await expect(source).toHaveValue(list);
  await source.press("Control+End");
  await page.keyboard.type(" more");

  await expect.poll(() => edited(page)).toBe(`${list} more`);

  await source.press("Escape");
  await view.locator("li", { hasText: "two" }).click();
  await page.keyboard.press("Delete");
  await expect.poll(() => edited(page)).toBe("");
});
