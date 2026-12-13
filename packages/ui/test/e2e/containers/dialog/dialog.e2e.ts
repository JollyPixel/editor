// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect
} from "../../fixtures.ts";
import { openExample } from "../../support/gallery.ts";
import {
  readPartStyle,
  resolveColor
} from "../../support/styles.ts";

type DialogHost = HTMLElement & {
  readonly closing: boolean;
  showModal(): Promise<void>;
  close(): void;
};

test.describe("Dialog", () => {
  test.use({
    example: "containers/dialog",
    exampleOptions: { theme: "dark" }
  });

  test("native Escape dismisses a declarative themed dialog", async({ page }) => {
    const host = page.locator("#delete-dialog");
    const dialog = host.locator("dialog");

    await page.getByRole("button", { name: "Open dialog" }).click();
    await expect(dialog).toHaveAttribute("open");
    await expect(host).toHaveAttribute("theme", "dark");
    await expect(host.locator(":scope > jolly-button")).toHaveCount(1);

    await page.keyboard.press("Escape");
    await expect(dialog).not.toHaveAttribute("open");
  });

  test("Enter runs the default action from a field", async({ page }) => {
    const dialog = page.locator("#rename-dialog");
    const input = dialog.locator("input");

    await page.locator("[data-action=default-action]").click();
    await expect(input).toBeFocused();
    await input.fill("Ground");
    await input.press("Enter");

    await expect(page.locator("main > div"))
      .toHaveAttribute("data-result", "renamed:Ground");
    await expect(dialog.locator("dialog")).not.toHaveAttribute("open");
  });

  test("the heading, the fields and the actions share one inset", async({ page }) => {
    const host = page.locator("#rename-dialog");

    await page.locator("[data-action=default-action]").click();
    await expect(host.locator("dialog")).toHaveAttribute("open");

    const frame = await measureBox(host.locator("dialog"));
    const title = await measureBox(host.locator(".title"));
    const field = await measureBox(host.locator("jolly-text"));
    const action = await measureBox(host.getByRole("button", { name: "Rename" }));
    const inset = field.x - frame.x;

    expect(inset).toBeGreaterThan(0);
    expect(title.x - frame.x).toBeCloseTo(inset, 0);
    expect(frame.x + frame.width - (action.x + action.width)).toBeCloseTo(inset, 0);
  });

  test("a tall dialog scrolls its body between a fixed header and footer", async({ page }) => {
    const host = page.locator("#long-dialog");

    await page.locator("[data-action=long-dialog]").click();
    await expect(host.locator("dialog")).toHaveAttribute("open");
    await expect(host.locator("header")).toBeInViewport({ ratio: 1 });
    await expect(host.locator("footer")).toBeInViewport({ ratio: 1 });

    const lastItem = host.getByText("scenes/level-60.scene");
    await expect(lastItem).not.toBeInViewport();
    await host.locator(".body").evaluate((body) => {
      body.scrollTop = body.scrollHeight;
    });
    await expect(lastItem).toBeInViewport();
    await expect(host.locator("header")).toBeInViewport({ ratio: 1 });

    const leading = await measureBox(host.locator("[data-action=copy-list]"));
    const cancel = await measureBox(host.getByRole("button", { name: "Cancel" }));
    expect(leading.x).toBeLessThan(cancel.x);
  });

  test("a danger action in the footer is filled with the danger colour", async({ page }) => {
    const host = page.locator("#long-dialog");
    const remove = host.locator("[data-action=delete]");

    await page.locator("[data-action=long-dialog]").click();
    await expect(host.locator("dialog")).toHaveAttribute("open");

    expect(await readPartStyle(remove, "button", "background-color"))
      .toBe(await resolveColor(host, "var(--jolly-intent-danger-fill)"));
  });

  test("the close button cancels without taking the opening focus", async({ page }) => {
    const result = page.locator("main > div");
    const host = page.locator("body > jolly-dialog");

    await page.locator("[data-action=prompt-helper]").click();
    await expect(host.locator("input")).toBeFocused();

    await host.getByRole("button", { name: "Close" }).click();
    await expect(result).toHaveAttribute("data-result", "null");
    await expect(host).toHaveCount(0);
  });

  test("a form dialog resolves its result, or null on cancel", async({ page }) => {
    const result = page.locator("main > div");
    const dialog = page.locator("gallery-rename-asset-dialog");
    const name = dialog.locator("jolly-text input");
    const rename = dialog.locator("[data-action=confirm]");

    await page.locator("[data-action=form-dialog]").click();
    await expect(name).toBeFocused();
    await expect(name).toHaveValue("hero.png");

    await name.fill("  ");
    await expect(rename).toHaveAttribute("disabled");
    await rename.dispatchEvent("click");
    await expect(dialog.locator("dialog")).toHaveAttribute("open");
    await expect(result).not.toHaveAttribute("data-result", "form:");
    await name.fill(" ogre.png ");
    await rename.click();
    await expect(result).toHaveAttribute("data-result", "form:ogre.png");

    await page.locator("[data-action=form-dialog]").click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(result).toHaveAttribute("data-result", "form:null");
  });

  test("an editable heading commits on Enter and on blur", async({ page }) => {
    const result = page.locator("main > div");
    const dialog = page.locator("#title-dialog");
    const title = dialog.getByRole("textbox", { name: "Title" });

    await page.locator("[data-action=editable-heading]").click();
    await expect(title).not.toBeFocused();
    await expect(title).toHaveValue("Lantern");

    await title.fill("  Torch  ");
    await title.press("Enter");
    await expect(result).toHaveAttribute("data-result", "heading:Torch");
    await expect(dialog.locator("dialog")).toHaveAttribute("open");

    await title.fill("Sconce");
    await title.blur();
    await expect(result).toHaveAttribute("data-result", "heading:Sconce");
  });

  test("Escape reverts an editable heading and keeps the dialog open", async({ page }) => {
    const result = page.locator("main > div");
    const dialog = page.locator("#title-dialog");
    const title = dialog.getByRole("textbox", { name: "Title" });

    await page.locator("[data-action=editable-heading]").click();
    await title.fill("Draft");
    await title.press("Escape");

    await expect(title).toHaveValue("Lantern");
    await expect(dialog.locator("dialog")).toHaveAttribute("open");
    await expect(result).not.toHaveAttribute("data-result", /heading:/);

    await title.fill("   ");
    await title.press("Enter");
    await expect(result).not.toHaveAttribute("data-result", /heading:/);
  });

  test("prompt and confirm helpers settle, trim and remove themselves", async({ page }) => {
    const result = page.locator("main > div");
    const helper = page.locator("body > jolly-dialog");
    const input = helper.locator("input");

    await page.locator("[data-action=prompt-helper]").click();
    await expect(helper).toHaveAttribute("theme", "dark");
    await expect(helper.locator("jolly-text")).toHaveCount(1);
    await expect(helper.locator("jolly-button")).toHaveCount(2);
    await input.fill("  Layer  ");
    await input.blur();
    await expect(input).toHaveValue("  Layer  ");
    await input.press("Enter");
    await expect(result).toHaveAttribute("data-result", "Layer");
    await expect(helper).toHaveCount(0);

    const opener = page.locator("[data-action=confirm-helper] button");
    for (const [key, expected] of [["Escape", "false"], ["Enter", "true"]]) {
      await opener.click();
      await expect(helper.locator("dialog")).toHaveAttribute("open");
      await page.keyboard.press(key);
      await expect(result).toHaveAttribute("data-result", expected);
      await expect(helper).toHaveCount(0);
      await expect(opener).toBeFocused();
    }
  });

  test("the choice helper resolves the picked action, or null on cancel", async({ page }) => {
    const result = page.locator("main > div");
    const dialog = page.locator("body > jolly-dialog");
    const open = page.locator("[data-action=choice-helper]");

    await open.click();
    await expect(dialog.locator("jolly-button"))
      .toHaveText(["Cancel", "Replace", "Add"]);
    await dialog.locator("jolly-button", { hasText: "Replace" }).click();
    await expect(result).toHaveAttribute("data-result", "replace");
    await expect(dialog).toHaveCount(0);

    await open.click();
    await page.keyboard.press("Enter");
    await expect(result).toHaveAttribute("data-result", "add");
    await expect(dialog).toHaveCount(0);

    await open.click();
    await dialog.locator("jolly-button", { hasText: "Cancel" }).click();
    await expect(result).toHaveAttribute("data-result", "null");
    await expect(dialog).toHaveCount(0);
  });

  test("an inline confirmation settles inside the open dialog", async({ page }) => {
    const result = page.locator("main > div");
    const host = page.locator("#inline-confirm-dialog");
    const dialog = host.locator("dialog");
    const remove = host.locator("[data-action=inline-remove]");
    const confirmation = host.locator(".confirmation");

    await page.locator("[data-action=inline-confirm]").click();
    const width = (await measureBox(dialog)).width;
    await remove.click();
    await expect(confirmation.getByRole("alert"))
      .toHaveText("3 blocks use this blockset and will lose their texture.");
    await expect(host.locator(".body")).toHaveAttribute("inert");
    expect((await measureBox(dialog)).width).toBe(width);
    await expect(remove).toBeHidden();
    await expect(page.locator("body > jolly-dialog")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(result).toHaveAttribute("data-result", "inline:false");
    await expect(dialog).toHaveAttribute("open");
    await expect(confirmation).toHaveCount(0);
    await expect(remove.locator("button")).toBeFocused();

    await remove.click();
    await expect(confirmation.locator("[data-action=confirm] button"))
      .toBeFocused();
    await page.keyboard.press("Enter");
    await expect(result).toHaveAttribute("data-result", "inline:true");
    await expect(dialog).not.toHaveAttribute("open");
  });

  test("a helper dialog stays mounted until its exit transition ends", async({ page }) => {
    const confirm = page.locator("body > jolly-dialog");
    await page.emulateMedia({ reducedMotion: "no-preference" });

    await page.locator("[data-action=confirm-helper]").click();
    await expect(confirm.locator("dialog")).toHaveAttribute("open");
    await confirm.evaluate(
      (host: HTMLElement) => host.style.setProperty("--jolly-duration-exit", "60s")
    );

    await page.keyboard.press("Escape");
    await expect(page.locator("main > div")).toHaveAttribute("data-result", "false");
    await expect(confirm.locator("dialog")).not.toHaveAttribute("open");
    await expect(confirm).toHaveCount(1);

    await confirm.locator("dialog").evaluate((dialog) => {
      for (const animation of dialog.getAnimations({ subtree: true })) {
        animation.finish();
      }
    });
    await expect(confirm).toHaveCount(0);
  });

  test("closing lasts until jolly-exited of the last exit transition", async({ page }) => {
    const host = page.locator("#delete-dialog");
    const dialog = host.locator("dialog");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await host.evaluate((element: HTMLElement) => {
      element.style.setProperty("--jolly-duration-exit", "60s");
      element.dataset.exits = "0";
      element.addEventListener("jolly-exited", () => {
        element.dataset.exits = String(Number(element.dataset.exits) + 1);
      });
    });
    function finishTransitions() {
      return dialog.evaluate((element) => {
        for (const animation of element.getAnimations({ subtree: true })) {
          animation.finish();
        }
      });
    }
    function closing() {
      return host.evaluate((element: DialogHost) => element.closing);
    }

    await page.getByRole("button", { name: "Open dialog" }).click();
    await expect(dialog).toHaveAttribute("open");
    await page.keyboard.press("Escape");
    await expect.poll(closing).toBe(true);
    await host.evaluate((element: DialogHost) => element.showModal());
    await expect(dialog).toHaveAttribute("open");
    expect(await closing()).toBe(false);
    await finishTransitions();

    const closingOnClose = await host.evaluate((element: DialogHost) => {
      element.close();

      return element.closing;
    });
    expect(closingOnClose).toBe(true);
    await expect(host).toHaveAttribute("data-exits", "0");
    await finishTransitions();
    await expect(host).toHaveAttribute("data-exits", "1");
    await expect.poll(closing).toBe(false);
  });
});

test("reduced motion opens a dialog without transitions", async({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openExample(page, "containers/dialog");

  await page.getByRole("button", { name: "Open dialog" }).click();
  const dialog = page.locator("#delete-dialog dialog");
  await expect(dialog).toHaveAttribute("open");
  expect(await dialog.evaluate(
    (element) => element.getAnimations({ subtree: true }).length
  )).toBe(0);
  await expect(dialog).toHaveCSS("opacity", "1");
});

test.describe("Input layers", () => {
  test.use({
    example: "scenarios/dialog-escape"
  });

  test("an open dialog claims keys from document listeners", async({ page }) => {
    const example = page.locator("main > .chrome-row");
    const dialog = example.locator("jolly-dialog dialog");

    await page.getByRole("button", { name: "Open dismissible dialog" }).click();
    await expect(dialog).toHaveAttribute("open");
    for (const key of ["KeyW", "Enter", "Tab", "Escape"]) {
      await page.keyboard.press(key);
    }
    await expect(dialog).not.toHaveAttribute("open");
    await expect(example).toHaveAttribute("data-viewport-keys", "");

    await page.keyboard.press("Escape");
    await expect(example).toHaveAttribute("data-viewport-keys", "Escape");
  });

  test("an open popover claims the Escape that closes it", async({ page }) => {
    const example = page.locator("main > .chrome-row");
    const field = example.locator("jolly-color");
    const popover = field.locator(".popover");

    await field.locator("button.swatch").click();
    await expect(popover).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(example).toHaveAttribute("data-viewport-keys", "");

    await page.keyboard.press("Escape");
    await expect(example).toHaveAttribute("data-viewport-keys", "Escape");
  });
});

test.describe("Dialog header", () => {
  test.use({
    example: "containers/dialog",
    exampleOptions: { theme: "dark" }
  });

  test("a danger intent draws its icon and raises an alert dialog", async({ page }) => {
    await page.locator("[data-action=intent-danger]").click();

    const dialog = page.getByRole("alertdialog", {
      name: "A dialog with the danger intent"
    });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("header jolly-icon"))
      .toHaveAttribute("name", "warning");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("a toned dialog becomes an area and paints its header", async({ page }) => {
    const host = page.locator("#toned-dialog");

    await page.locator("[data-action=toned-dialog]").click();
    await expect(host.locator("dialog")).toHaveAttribute("open");
    await expect(host).toHaveAttribute("toned");

    expect(await readPartStyle(host, "header", "background-color"))
      .toBe(await resolveColor(host, "var(--jolly-tone-teal-fill)"));
  });

  test("a dialog in a toned pane takes the pane's tone over its icon's", async({ page }) => {
    const host = page.locator("#pane-dialog");

    await page.locator("[data-action=pane-dialog]").click();
    await expect(host.locator("dialog")).toHaveAttribute("open");

    expect(await readPartStyle(host, "header", "background-color"))
      .toBe(await resolveColor(host, "var(--jolly-tone-sky-fill)"));
  });
});
