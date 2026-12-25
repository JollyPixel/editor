// Import Internal Dependencies
import {
  test,
  expect,
  playground
} from "./fixtures.ts";
import {
  BLACK,
  TEXTURE_SIZE
} from "./support/canvas.ts";
import { canvasManager } from "./support/canvasManager.ts";
import {
  pngFile,
  uniqueName
} from "./support/files.ts";
import type { PixelArtPanel } from "./support/panel.ts";
import type { PixelDrawPanel } from "../../src/index.ts";

// CONSTANTS
const kImportSize = {
  x: 8,
  y: 6
};
const kImportColor = "#22aa66ff";

async function importPng(
  panel: PixelArtPanel,
  name: string,
  size = kImportSize
): Promise<void> {
  await panel.import(await pngFile(`${name}.png`, size, [
    { x: 7, y: 5, color: kImportColor }
  ]));
}

async function addThroughDialog(
  panel: PixelArtPanel,
  name: string
): Promise<string | null> {
  const { tabs } = panel.textures;
  const count = Math.max(await tabs.count(), 1);
  await importPng(panel, name);
  await panel.importDialog.addAsNew.click();
  await expect(panel.importDialog.dialog).toBeHidden();
  await expect(tabs).toHaveCount(count + 1);
  await expect(tabs.last()).toHaveText(name);
  await expect(tabs.last()).toHaveAttribute("aria-selected", "true");

  const { activeTextureId } = await panel.textures.activeState();
  await panel.page.waitForFunction(
    (id) => id !== null && window.pixelArtEditor?.tabs.isSynced(id) === true,
    activeTextureId
  );

  return activeTextureId;
}

test.describe("import policy ask", () => {
  test.use({ editor: playground({ importPolicy: "ask" }) });

  test("Cancel keeps the texture, Replace current replaces it without a tab", async({ panel }) => {
    const { dialog, uvSize, addAsNew, cancel, replaceCurrent } = panel.importDialog;
    await importPng(panel, "ask");
    await expect(addAsNew).toBeVisible();
    await expect(uvSize).toHaveCount(0);
    await cancel.click();
    await expect(dialog).toBeHidden();
    expect(await panel.canvas.size()).toEqual(TEXTURE_SIZE);

    await importPng(panel, "ask");
    await replaceCurrent.click();
    await expect.poll(() => panel.canvas.size()).toEqual(kImportSize);
    await panel.canvas.expectPixels([7, 5, kImportColor]);
    await expect(panel.textures.strip).toHaveCount(0);
  });

  test("Add as new creates a cube of the picked UV size", async({ panel }) => {
    const { uvSize, addAsNew } = panel.importDialog;
    await importPng(panel, uniqueName("uv-size"), { x: 64, y: 64 });

    await expect(uvSize.locator("option"))
      .toHaveText(["16 × 16", "32 × 32", "64 × 64", "128 × 128", "256 × 256"]);
    await expect(uvSize.locator("option:disabled")).toHaveText(["128 × 128", "256 × 256"]);
    await expect(uvSize.locator("option:checked")).toHaveText("16 × 16");
    await uvSize.selectOption({ label: "32 × 32" });
    await addAsNew.click();

    await expect(panel.textures.tabs).toHaveCount(2);
    await expect.poll(() => panel.uv.regions())
      .toMatchObject([{ rect: { width: 32, height: 32 } }]);
    const [{ id }] = await panel.uv.regions();
    const manager = await canvasManager(panel.root);
    expect(await manager.evaluate(({ uv }) => uv.selectedRegionId)).toBe(id);
  });

  test("Add as new opens a tab with its own pixels, history and camera", async({ panel, page }) => {
    const { canvas, modes, textures, undoButton } = panel;
    await modes.select("paint");
    await canvas.click({ x: 5, y: 5 });
    await expect(undoButton).toBeEnabled();
    await modes.select("fill");
    const first = await textures.activeState();

    const addedId = await addThroughDialog(panel, uniqueName("ask-add"));
    expect(await textures.activeState()).toMatchObject({
      activeTextureId: addedId,
      size: kImportSize,
      mode: "fill",
      canUndo: false
    });
    await expect(undoButton).toBeDisabled();
    await canvas.expectPixels([7, 5, kImportColor]);
    await canvas.hover({ x: 1, y: 1 });
    await page.keyboard.press("Control+z");

    await textures.tabs.first().click();
    const restored = await textures.activeState();
    expect(restored).toMatchObject({
      activeTextureId: first.activeTextureId,
      size: TEXTURE_SIZE,
      mode: "fill",
      canUndo: true
    });
    await canvas.expectPixels([5, 5, BLACK]);
    await expect(undoButton).toBeEnabled();

    await textures.tabs.last().click();
    expect((await textures.activeState()).camera).not.toEqual(restored.camera);
    await textures.tabs.first().click();
    expect((await textures.activeState()).camera).toEqual(restored.camera);
  });

  test("closing the active tab selects its neighbour, the last close hides the strip", async({ panel }) => {
    const { strip, tabs } = panel.textures;
    async function expectFitted(): Promise<void> {
      await expect.poll(() => panel.root.evaluate((element: PixelDrawPanel) => {
        const canvas = element.canvasManager;
        const host = canvas?.canvas();
        const box = host?.getBoundingClientRect();
        const expected = [Math.round(box?.width ?? 0), Math.round(box?.height ?? 0)];

        return [
          [host?.width, host?.height],
          [canvas?.viewport.canvasWidth, canvas?.viewport.canvasHeight]
        ].filter((size) => size.join() !== expected.join());
      })).toEqual([]);
    }
    const first = (await panel.textures.activeState()).activeTextureId;
    const second = uniqueName("ask-close-b");
    const third = uniqueName("ask-close-c");
    const secondId = await addThroughDialog(panel, second);
    await expectFitted();
    await addThroughDialog(panel, third);
    await expect(tabs.first()).toHaveAttribute("aria-selected", "false");

    await panel.textures.closeButton(third).click();
    await expect(tabs).toHaveCount(2);
    expect(await panel.textures.activeState()).toMatchObject({
      activeTextureId: secondId,
      textureIds: [first, secondId]
    });

    await panel.textures.closeButton(second).click();
    await expect(strip).toHaveCount(0);
    expect(await panel.textures.activeState()).toMatchObject({
      activeTextureId: first,
      textureIds: [first],
      size: TEXTURE_SIZE
    });
    await expectFitted();
  });
});

test.describe("import progress", () => {
  test.use({ editor: playground({ importPolicy: "ask", addDelay: 1_500 }) });

  test("a busy scrim covers the stage until the host has added the dropped texture", async({ panel }) => {
    const { busy, importButton } = panel;
    const name = uniqueName("busy-add");
    await panel.canvas.drop({ x: 20, y: 20 }, await pngFile(`${name}.png`, { x: 4, y: 3 }));
    await panel.importDialog.addAsNew.click();

    await expect(busy).toContainText(`Adding ${name}`);
    await expect(busy.locator("jolly-spinner")).toHaveCount(1);
    await expect(busy).toHaveCount(0, { timeout: 10_000 });
    await expect(panel.textures.tabs).toHaveText([/.+/, name]);
    await expect(importButton).toBeEnabled();
  });
});
