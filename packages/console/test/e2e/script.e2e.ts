// Import Internal Dependencies
import {
  test,
  expect
} from "./fixtures.ts";

test("an overflowing script takes the focus and Escape discards the draft", async({ example, page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await example.registerBulk("An editable variable with a long description ".repeat(8));
  await example.submit("/script bulk");
  await expect(example.scriptEditor).toBeFocused();

  const scroller = example.script.locator(".scroller");
  const overflow = await scroller.evaluate((element) => {
    return {
      vertical: element.scrollHeight > element.clientHeight,
      horizontal: element.scrollWidth > element.clientWidth
    };
  });
  expect(overflow).toEqual({ vertical: true, horizontal: true });
  await expect(scroller).toHaveCSS("outline-style", "none");
  const [textarea, overlay] = await scroller.evaluate(
    (element) => ["textarea", "pre"].map(
      (selector) => element.querySelector(selector)?.getBoundingClientRect().toJSON()
    )
  );
  expect(overlay).toEqual(textarea);

  const text = await example.scriptEditor.inputValue();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("; edited");
  await expect(example.scriptEditor).toHaveValue(`${text}; edited`);

  await page.keyboard.press("Escape");
  await expect(example.prompt).toBeFocused();
  await example.submit("/script bulk");
  await expect(example.scriptEditor).toHaveValue(text);
});

test("Ctrl+S refuses an invalid value, then applies every edit", async({ example, page }) => {
  await example.submit("/script brush");
  await expect(example.scriptEditor).toBeFocused();
  const text = await example.scriptEditor.inputValue();

  await example.scriptEditor.fill(text.replace("size = 1", "size = big"));
  await expect(example.scriptStatus).toContainText("Expected a number, got \"big\"");
  await page.keyboard.press("Control+s");
  await expect(example.scriptEditor).toBeFocused();
  await expect(example.output("brush-size")).toHaveText("1");

  await example.scriptEditor.fill(
    text.replace("size = 1", "size = 4").replace("ghost = true", "ghost = off")
  );
  await expect(example.scriptStatus).toHaveText("2 changes");
  await page.keyboard.press("Control+s");

  await expect(example.prompt).toBeFocused();
  await expect(example.output("brush-size")).toHaveText("4");
  await expect(example.output("brush-ghost")).toHaveText("false");
  await expect(example.log).toContainText("brush.size 4");
});
