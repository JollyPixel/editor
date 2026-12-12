// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect,
  type Locator
} from "../fixtures.ts";
import { fieldRow, openExample } from "../support/gallery.ts";

async function insets(
  field: Locator
): Promise<{ start: number; end: number; }> {
  const [outer, inner] = await Promise.all([
    measureBox(field),
    measureBox(field.locator("input"))
  ]);

  return {
    start: Math.round(inner.x - outer.x),
    end: Math.round((outer.x + outer.width) - (inner.x + inner.width))
  };
}

test("label-less fields inset their value symmetrically", async({ page }) => {
  await openExample(page, "scenarios/unlabeled-fields");

  function row(state: string): Locator {
    return fieldRow(page, "jolly-text", state);
  }
  const plain = await insets(row("unlabeled"));

  await test.step("both edges match without a label", async() => {
    expect(plain.start).toBe(plain.end);
  });

  await test.step("a label keeps its column", async() => {
    expect((await insets(row("labelled"))).start)
      .toBeGreaterThan(plain.start);
  });

  await test.step("a lock leaves the value where it is", async() => {
    const locked = row("unlabeled+locked");
    await expect(locked).toHaveAttribute("locked", "");
    expect(await insets(locked)).toEqual(plain);
  });

  await test.step("stacked layout drops the empty label line", async() => {
    const stacked = row("unlabeled+top");
    await expect(stacked.locator(".leading")).toBeHidden();

    const { start, end } = await insets(stacked);
    expect(start).toBe(end);
  });

  await test.step("help text aligns with the value", async() => {
    const field = row("unlabeled+description");
    const [outer, description] = await Promise.all([
      measureBox(field),
      measureBox(field.locator(".description"))
    ]);

    expect(Math.round(description.x - outer.x))
      .toBe((await insets(field)).start);
  });

  await test.step("a raised end inset leaves the start at the smaller inset", async() => {
    const field = row("unlabeled");
    await field.evaluate((element: HTMLElement) => {
      element.style.setProperty("--jolly-field-inset-start", "0px");
      element.style.setProperty("--jolly-field-inset-end", "4px");
    });

    expect(await insets(field)).toEqual({ start: 0, end: 4 });
  });
});

test("a zero label gap puts the label at the start inset unless a lock gutter shows", async({ page }) => {
  await openExample(page, "scenarios/unlabeled-fields");

  const field = fieldRow(page, "jolly-text", "labelled");
  async function labelStart(): Promise<number> {
    const [outer, label] = await Promise.all([
      measureBox(field),
      measureBox(field.locator(".label"))
    ]);

    return Math.round(label.x - outer.x);
  }

  await field.evaluate((element: HTMLElement) => {
    element.style.setProperty("--jolly-field-inset-start", "0px");
    element.style.setProperty("--jolly-field-label-gap", "0px");
    element.style.setProperty("--jolly-gutter-width", "0px");
  });
  expect(await labelStart()).toBe(0);

  await field.evaluate((element: HTMLElement) => {
    element.style.setProperty("--jolly-gutter-width", "14px");
  });
  expect(await labelStart()).toBe(18);
});

test.describe("field layout", () => {
  test.use({
    example: "scenarios/field-layout"
  });

  test("a modified row keeps the value column of its neighbours", async({ page }) => {
    const section = page.locator("[data-state=\"revert\"]");
    const modified = section.locator("jolly-number[data-role=\"modified\"]");
    const plain = section.locator("jolly-number[data-role=\"default\"]");
    await expect(modified.locator(".revert")).toBeVisible();
    await expect(plain.locator(".revert")).toHaveCount(0);

    const [modifiedValue, plainValue] = await Promise.all([
      measureBox(modified.locator(".value")),
      measureBox(plain.locator(".value"))
    ]);
    expect(modifiedValue.x).toBe(plainValue.x);
    expect(modifiedValue.width).toBe(plainValue.width);
  });

  test("a tooltip description keeps its row one row tall", async({ page }) => {
    const block = page.locator("[data-display=\"block\"] jolly-number");
    const field = page.locator("[data-display=\"tooltip\"] jolly-number");
    const hint = field.locator(".hint");
    const tooltip = field.getByRole("tooltip", { includeHidden: true });

    await expect(field.locator(".description")).toHaveCount(0);
    expect((await measureBox(field)).height)
      .toBeLessThan((await measureBox(block)).height);
    await expect(hint).toHaveAccessibleName("More information about Speed");

    await test.step("hover shows the description", async() => {
      await hint.hover();
      await expect(tooltip).toBeVisible();
      await expect(tooltip).toHaveText(
        "Units per second, before the sprint multiplier"
      );
      await page.mouse.move(0, 0);
      await expect(tooltip).toBeHidden();
    });

    await test.step("keyboard focus shows it and Escape hides it", async() => {
      await field.locator("input").focus();
      await page.keyboard.press("Shift+Tab");
      await expect(hint).toBeFocused();
      await expect(tooltip).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();
    });
  });

  test("a caption sits under its label and folds into the hint", async({ page }) => {
    const field = page.locator("[data-display=\"caption\"] jolly-number");
    const folded = page.locator("[data-display=\"caption-folded\"] jolly-number");
    const caption = field.locator(".label-cell .label-caption");
    const input = field.locator("input");

    await test.step("the caption replaces the line under the row", async() => {
      await expect(caption).toHaveText(
        "Units per second, before the sprint multiplier"
      );
      await expect(field.locator(".description")).toHaveCount(0);
      await expect(field.locator(".hint")).toBeHidden();

      const [label, text, value] = await Promise.all([
        measureBox(field.locator(".label")),
        measureBox(caption),
        measureBox(input)
      ]);
      expect(text.y).toBeGreaterThanOrEqual(label.y + label.height - 1);
      expect(Math.round(value.y)).toBe(Math.round(label.y));
    });

    await test.step("the unit sits inside the box and stays out of the value", async() => {
      const unit = field.locator(".unit");
      await expect(unit).toHaveText("u/s");
      const [box, suffix] = await Promise.all([
        measureBox(input),
        measureBox(unit)
      ]);
      expect(suffix.x + suffix.width).toBeLessThanOrEqual(box.x + box.width);
      await expect(input).toHaveValue("2");
      await expect(input).toHaveAttribute("aria-description", /Unit: u\/s/);
    });

    await test.step("the caption properties fold it into the hint", async() => {
      await expect(folded.locator(".label-caption")).toBeHidden();
      await expect(folded.locator(".hint")).toBeVisible();
      const [label, hint] = await Promise.all([
        measureBox(folded.locator(".label")),
        measureBox(folded.locator(".hint"))
      ]);
      expect(hint.x).toBeGreaterThanOrEqual(label.x + label.width);
      expect((await measureBox(folded)).height)
        .toBeLessThan((await measureBox(field)).height);
    });

    await test.step("a select caption wraps from the label edge", async() => {
      const select = page.locator("[data-display=\"caption\"] jolly-select");
      const [label, text] = await Promise.all([
        measureBox(select.locator(".label")),
        measureBox(select.locator(".label-caption"))
      ]);
      expect(Math.round(text.x)).toBe(Math.round(label.x));
      expect(text.height).toBeGreaterThan(label.height);
    });
  });

  test("auto labels stack while the row is narrower than stack-below", async({ page }) => {
    const box = page.locator("[data-role=\"auto-stack\"]");
    const rows = box.locator(
      ":scope > :is(jolly-text, jolly-vector3, jolly-property-row)"
    );
    const text = box.locator("jolly-text");

    async function labelAboveValue(): Promise<boolean> {
      const [label, value] = await Promise.all([
        measureBox(text.locator(".label")),
        measureBox(text.locator("input"))
      ]);

      return label.y + label.height <= value.y;
    }

    await expect(rows).toHaveCount(3);
    for (const row of await rows.all()) {
      await expect(row).not.toHaveAttribute("stacked");
    }
    expect(await labelAboveValue()).toBe(false);

    await box.evaluate((element) => {
      element.style.width = "220px";
    });
    for (const row of await rows.all()) {
      await expect(row).toHaveAttribute("stacked", "");
    }
    expect(await labelAboveValue()).toBe(true);

    await box.evaluate((element) => {
      element.style.setProperty("--jolly-field-inset-start", "0px");
    });
    const [label, value] = await Promise.all([
      measureBox(text.locator(".label")),
      measureBox(text.locator("input"))
    ]);
    expect(Math.round(value.x)).toBe(Math.round(label.x));

    await box.evaluate((element) => {
      element.style.removeProperty("--jolly-field-inset-start");
      element.style.width = "420px";
    });
    await expect(text).not.toHaveAttribute("stacked");
  });

  test("a transform stacks its three rows together", async({ page }) => {
    const box = page.locator("[data-role=\"auto-stack-transform\"]");
    const transform = box.locator("jolly-transform");
    const rows = transform.locator(":is(jolly-vector3, jolly-quaternion)");
    await expect(rows).toHaveCount(3);
    await expect(transform).not.toHaveAttribute("stacked");

    await box.evaluate((element) => {
      element.style.width = "220px";
    });
    await expect(transform).toHaveAttribute("stacked", "");
    for (const row of await rows.all()) {
      await expect(row).toHaveAttribute("label-position", "top");
    }
  });

  test("a property row shares the label and value columns of fields", async({ page }) => {
    const column = page.locator("[data-display=\"block\"]");
    const field = column.locator("jolly-number");
    const row = column.locator("jolly-property-row");
    const [fieldLabel, rowLabel, fieldValue, rowValue] = await Promise.all([
      measureBox(field.locator(".label")),
      measureBox(row.locator(".label")),
      measureBox(field.locator(".value")),
      measureBox(row.locator(".value"))
    ]);

    expect(rowLabel.x).toBe(fieldLabel.x);
    expect(rowValue.x).toBe(fieldValue.x);
  });
});
