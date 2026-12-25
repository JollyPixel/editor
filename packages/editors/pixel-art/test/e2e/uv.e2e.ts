// Import Internal Dependencies
import {
  test,
  expect,
  playground
} from "./fixtures.ts";
import { canvasManager } from "./support/canvasManager.ts";
import type { PixelArtPanel } from "./support/panel.ts";

// CONSTANTS
const kCubeCell = { x: 8, y: 8 };

async function readSelectedRegion(
  panel: PixelArtPanel
) {
  const manager = await canvasManager(panel.root);

  return manager.evaluate(({ uv }) => {
    const region = uv.selectedRegionId === null ? undefined : uv.get(uv.selectedRegionId);
    const geometries = region?.activeSlots.map((slot) => [slot, region.slotGeometry(slot)]) ?? [];

    return {
      state: region?.state,
      slot: uv.selectedSlot,
      faces: Object.fromEntries(geometries)
    };
  });
}

test.beforeEach(async({ panel }) => {
  await panel.modes.select("uv");
  await panel.viewOptions.apply({ all: true });
  await panel.uv.createCube.click();
});

test("the state menu follows the selection and lists the other two states", async({ panel, page }) => {
  const { stateMenu, stateOptions } = panel.uv;
  await expect(stateMenu).toHaveCount(0);

  await panel.canvas.click(kCubeCell);
  await expect(stateMenu).toHaveAccessibleName("Region state: Stacked");
  await stateMenu.hover();
  await expect(stateOptions).toHaveText(["Unfolded", "Free"]);
  await page.mouse.move(0, 0);
  await expect(stateOptions).toHaveCount(0);

  await stateMenu.hover();
  await stateOptions.last().click();
  await expect(stateMenu).toHaveAccessibleName("Region state: Free");
  await stateMenu.click();
  await expect(stateOptions).toHaveText(["Stacked", "Unfolded"]);
  await page.keyboard.press("Escape");

  await panel.canvas.click({ x: 70, y: 70 });
  await expect(stateMenu).toHaveCount(0);
  await panel.canvas.click(kCubeCell);
  await panel.uv.delete.click();
  await expect(stateMenu).toHaveCount(0);
  expect(await panel.uv.regions()).toEqual([]);
});

test("a freed face is dragged and turned alone, stacking keeps it and undo restores the others", async({
  panel,
  page
}) => {
  const { uv, canvas } = panel;
  await canvas.click(kCubeCell);
  await expect(uv.rotateClockwise).toHaveAccessibleName("Rotate region clockwise");
  await uv.rotateClockwise.click();
  await expect(panel.root.locator("[part=uv-orientation-marker]")).toHaveCount(1);
  await panel.root.getByRole("button", { name: "Rotate region counter-clockwise" }).click();

  await uv.changeState("free");
  await canvas.drag([kCubeCell, { x: 40, y: 8 }], { steps: 1 });
  await expect(uv.rotateClockwise).toHaveAccessibleName("Rotate slot \"front\" clockwise");
  await page.keyboard.press("r");
  const freed = {
    state: "free",
    slot: "front",
    faces: {
      front: { x: 32, y: 0, rotation: 1 },
      back: { x: 0, y: 0 }
    }
  };
  await expect.poll(() => readSelectedRegion(panel)).toMatchObject(freed);

  await uv.changeState("stacked");
  await expect.poll(() => readSelectedRegion(panel)).toMatchObject({
    state: "stacked",
    faces: { back: { x: 32, y: 0 } }
  });
  await panel.undoButton.click();
  await expect.poll(() => readSelectedRegion(panel)).toMatchObject({
    state: freed.state,
    faces: freed.faces
  });
});

test.describe("3D preview", () => {
  test.use({ editor: playground({ runtime: true }) });

  test("each region owns exactly one preview mesh", async({ panel, page }) => {
    function meshCount() {
      return page.evaluate(() => window.pixelArtEditor?.preview?.scene.meshCount);
    }
    await expect.poll(meshCount).toBe(1);

    await panel.uv.createCube.click();
    await expect.poll(meshCount).toBe(2);
    await panel.uv.createRamp.click();
    await expect.poll(meshCount).toBe(3);
  });
});
