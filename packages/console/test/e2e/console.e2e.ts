// Import Internal Dependencies
import {
  test,
  expect
} from "./fixtures.ts";

test("closing restores the focus and reopening starts from an empty prompt", async({ example, page }) => {
  const notes = page.getByRole("textbox", { name: "Notes" });
  await notes.click();

  await example.open();
  await example.prompt.fill("brush.si");
  await example.close();
  await expect(notes).toBeFocused();

  await example.open();
  await expect(example.prompt).toHaveValue("");
  await expect(example.group("Namespaces")).toContainText("brush");

  await page.keyboard.press("Control+k");
  await expect(example.prompt).toBeHidden();
});

test("Ctrl+K dismisses an open dialog, unless it is not dismissible", async({ example, page }) => {
  const locked = page.locator("#locked-dialog dialog");
  await page.getByRole("button", { name: "Open locked dialog" }).click();
  await expect(locked).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(locked).toBeVisible();
  await expect(example.prompt).toBeHidden();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(locked).toBeHidden();

  const dialog = page.locator("#dialog dialog");
  await page.getByRole("button", { name: "Open dialog", exact: true }).click();
  await expect(dialog).toBeVisible();
  await example.open();
  await expect(dialog).toBeHidden();
});

test("clicking a toggle flips it and keeps the prompt focused", async({ example }) => {
  await example.open();
  const ghost = example.group("Toggles").getByRole("option", { name: "brush.ghost" });
  await expect(ghost).toHaveAttribute("aria-checked", "true");

  await ghost.click();

  await expect(example.output("brush-ghost")).toHaveText("false");
  await expect(ghost).toHaveAttribute("aria-checked", "false");
  await expect(example.prompt).toBeFocused();
});

test("search, Enter, Enter reads a variable", async({ example }) => {
  await example.open();
  await example.prompt.fill("brush.si");
  await expect(example.options.first()).toContainText("brush.size");
  await expect(example.usage).toContainText("brush.size <number> = 1");

  await example.prompt.press("Enter");
  await expect(example.prompt).toHaveValue("brush.size");

  await example.prompt.press("Enter");
  await expect(example.lastEntry).toHaveText("1");
  await expect(example.prompt).toHaveValue("");
});

test("the gray suffix shows at the end of the line only and completes it", async({ example }) => {
  await example.open();
  await example.prompt.fill("/brush.gr");
  await expect(example.completion).toHaveText("ow");

  await example.prompt.press("ArrowLeft");
  await expect(example.completion).toBeHidden();
  await example.prompt.press("End");
  await expect(example.completion).toHaveText("ow");

  await example.prompt.press("ArrowRight");
  await expect(example.prompt).toHaveValue("/brush.grow");
});

test("results follow the registry, the highlight stays in view and a new query scrolls to the top", async({
  example
}) => {
  await example.open();
  await example.prompt.fill("bulk.ite");
  await expect(example.options).toHaveCount(0);
  await example.registerBulk();
  await expect(example.options).toHaveCount(40);

  await example.prompt.press("ArrowUp");
  await expect(example.options.last()).toHaveAttribute("aria-selected", "true");
  await expect(example.options.last()).toBeInViewport();

  await example.prompt.press("m");
  await expect(example.options.first()).toHaveAttribute("aria-selected", "true");
  await expect(example.options.first()).toBeInViewport();
});

test("long output folds until expanded", async({ example, page }) => {
  await page.evaluate(() => {
    document.querySelector("jolly-console")?.console?.registerCommand("lines", {
      description: "Print twenty lines",
      args: [],
      execute: (_, ctx) => ctx.print(
        Array.from({ length: 20 }, (_line, index) => `line ${index + 1}`).join("\n")
      )
    });
  });
  await example.submit("/lines");
  await expect(example.lastEntry).toContainText("line 6");
  await expect(example.lastEntry).not.toContainText("line 7");

  await example.lastEntry.getByRole("button", { name: "Show 14 more lines" }).click();

  await expect(example.lastEntry).toContainText("line 20");
  await expect(example.prompt).toBeFocused();
});

test("the prompt shows the scope entered with /cd", async({ example }) => {
  await example.submit("/cd brush");
  await expect(example.scope).toHaveText("brush");

  await example.submit("/cd");
  await expect(example.scope).toBeHidden();
});
