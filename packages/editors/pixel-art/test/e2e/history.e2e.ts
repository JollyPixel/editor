// Import Internal Dependencies
import { test, expect } from "./fixtures.ts";
import {
  BLACK,
  CLEAR
} from "./support/canvas.ts";

test("the toolbar buttons revert and reapply a stroke, counting the steps", async({ panel }) => {
  const { canvas, undoButton, redoButton } = panel;
  await panel.modes.select("paint");
  await expect(undoButton).toBeDisabled();
  await expect(redoButton).toBeDisabled();

  await canvas.click({ x: 65, y: 2 });
  await canvas.expectPixels([65, 2, BLACK]);
  await expect(undoButton.locator(".rail-count")).toHaveText("1");

  await undoButton.click();
  await canvas.expectPixels([65, 2, CLEAR]);
  await expect(undoButton).toBeDisabled();
  await expect(undoButton.locator(".rail-count")).toHaveCount(0);
  await expect(redoButton.locator(".rail-count")).toHaveText("1");

  await redoButton.click();
  await canvas.expectPixels([65, 2, BLACK]);
  await expect(redoButton).toBeDisabled();
});

test("clearing asks first, and keeps the pixels of UV slots unless the option is checked", async({
  panel,
  page
}) => {
  const { canvas, clearButton } = panel;
  const dialog = page.locator("clear-texture-dialog");
  const confirm = dialog.getByRole("button", { name: "Clear", exact: true });
  const clearUv = dialog.getByRole("checkbox");
  await canvas.seed(
    { x: 73, y: 5, color: "#000000" },
    { x: 69, y: 5, color: "#000000" }
  );

  await clearButton.click();
  await expect(dialog.getByText(
    "Clear the entire texture and make every pixel transparent?"
  )).toBeVisible();
  await expect(clearUv).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog.getByRole("alertdialog")).toBeHidden();
  await canvas.expectPixels([69, 5, BLACK], [73, 5, BLACK]);

  await panel.uv.addRegion({ x: 72, y: 4, width: 4, height: 4 });
  await clearButton.click();
  await expect(dialog.getByText(
    "Pixels inside UV slots are kept unless the option below is checked."
  )).toBeVisible();
  await expect(clearUv).not.toBeChecked();
  await confirm.click();
  await expect(dialog.getByRole("alertdialog")).toBeHidden();
  await canvas.expectPixels([69, 5, CLEAR], [73, 5, BLACK]);

  await clearButton.click();
  await clearUv.check();
  await confirm.click();
  await canvas.expectPixels([69, 5, CLEAR], [73, 5, CLEAR]);
});
