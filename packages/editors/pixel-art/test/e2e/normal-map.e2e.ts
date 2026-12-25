// Import Third-party Dependencies
import { measureBox } from "@jolly-pixel/e2e";
import type * as THREE from "three";

// Import Internal Dependencies
import {
  test,
  expect,
  playground
} from "./fixtures.ts";
import { TEXTURE_SIZE } from "./support/canvas.ts";
import { downloadPng } from "./support/files.ts";
import type { PixelDrawPanel } from "../../src/index.ts";

// CONSTANTS
const kFlat = [128, 128, 255, 255];
const kFlatHex = "#8080ffff";
const kBump = { x: 30, y: 20 };
const kBesideBump = { x: 29, y: 20 };
const kCubeCell = { x: 8, y: 8 };

test("enable, view, override a region and export the normal map", async({ panel, page }) => {
  const { normalMap, modes, canvas } = panel;
  const { root: dock, exportMenu } = normalMap;
  await canvas.seed(
    { x: 0, y: 0, width: TEXTURE_SIZE.x, height: TEXTURE_SIZE.y, color: "#808080" },
    { ...kBump, color: "#ffffff" },
    { ...kCubeCell, color: "#ffffff" }
  );

  await normalMap.enable();
  expect((await normalMap.state()).config).toMatchObject({ zones: [] });

  await normalMap.normalView.click();
  expect(await normalMap.state()).toMatchObject({
    view: "normal",
    mode: "move"
  });
  await expect(modes.button("paint")).toBeDisabled();
  await expect(panel.importButton).toBeDisabled();
  await expect.poll(() => canvas.renderedPixels([kBesideBump, { x: 50, y: 5 }]))
    .toEqual([expect.not.stringMatching(kFlatHex), kFlatHex]);

  await modes.select("uv");
  await panel.viewOptions.apply({ all: true });
  await panel.uv.createCube.click();
  await canvas.click(kCubeCell);
  await normalMap.override.click();
  await expect(dock.locator("[part=normal-map-zone]")).toHaveText(/cube-1/);
  await expect(dock.locator("[part=normal-map-target]")).toHaveText("cube-1");
  await dock.locator("jolly-checkbox[label=\"Off for this UV\"] input").check();
  expect((await normalMap.state()).config?.zones).toEqual([
    { regionId: expect.any(String), settings: "off" }
  ]);

  const [opengl, directx, albedo] = [
    "Normal map — OpenGL (Y+)",
    "Normal map — DirectX (Y-)",
    "Albedo texture"
  ].map((name) => normalMap.exportItem(name));
  const exported: Awaited<ReturnType<typeof downloadPng>>[] = [];
  for (const item of [opengl, directx, albedo]) {
    await exportMenu.press("Enter");
    exported.push(await downloadPng(page, () => item.press("Enter")));
    await expect(item).toBeHidden();
  }
  expect(exported.map(({ name }) => name))
    .toEqual(["texture.normal.png", "texture.normal.png", "texture.png"]);
  expect(exported.map(({ size }) => size)).toEqual([TEXTURE_SIZE, TEXTURE_SIZE, TEXTURE_SIZE]);
  expect(exported[0].pixelAt({ x: 7, y: 8 })).toEqual(kFlat);
  const bumped = exported[0].pixelAt(kBesideBump);
  expect(bumped).not.toEqual(kFlat);
  expect(exported[1].pixelAt(kBesideBump))
    .toEqual([bumped[0], 255 - bumped[1], bumped[2], 255]);
  expect(exported[2].pixelAt(kBump)).toEqual([255, 255, 255, 255]);

  await normalMap.albedoView.click();
  await expect(modes.button("paint")).toBeEnabled();
  await expect.poll(() => canvas.renderedPixels([kBump])).toEqual(["#ffffffff"]);
});

test("actions appear only while enabled, and Albedo gives the displaced tool back", async({ panel }) => {
  const { normalMap, modes } = panel;
  const { exportMenu, override, enableBox, views, normalView, albedoView } = normalMap;
  await modes.select("uv");
  await expect(panel.exportButton).toBeVisible();
  for (const action of [exportMenu, override, views]) {
    await expect(action).toBeHidden();
  }

  await normalMap.enable();
  await expect(exportMenu).toBeEnabled();
  await expect(override).toBeDisabled();

  await modes.select("fill");
  await normalView.click();
  await expect(normalView).toHaveAttribute("aria-checked", "true");
  expect((await normalMap.state()).mode).toBe("move");
  await albedoView.click();
  expect((await normalMap.state()).mode).toBe("fill");

  await normalView.click();
  await enableBox.uncheck();
  for (const action of [exportMenu, override, views]) {
    await expect(action).toBeHidden();
  }
  expect((await normalMap.state()).view).toBe("albedo");
  await expect(modes.button("paint")).toBeEnabled();

  await enableBox.check();
  await expect(exportMenu).toBeEnabled();
  await expect(albedoView).toHaveAttribute("aria-checked", "true");
});

test("the color dock and the normal map dock never open together", async({ panel }) => {
  const { colors, normalMap } = panel;
  async function expectOpen(
    color: boolean,
    normal: boolean
  ): Promise<void> {
    await expect(colors.dock).toBeVisible({ visible: color });
    await expect(normalMap.root).toBeVisible({ visible: normal });
    await expect(panel.root).toHaveJSProperty("colorDocked", color);
  }

  await colors.dockToggle.click();
  await expectOpen(true, false);
  await normalMap.enable();
  await expectOpen(false, true);
  await colors.dockToggle.click();
  await expectOpen(true, false);
  await normalMap.normalView.click();
  await expectOpen(false, true);
});

test("top and bottom toolbars stay reachable as the panel narrows", async({ panel }) => {
  const { normalMap, viewOptions } = panel;
  await normalMap.enable();
  await panel.root.evaluate((element) => element.setAttribute("uv-access", "view"));

  for (const width of [600, 350, 240]) {
    await panel.root.evaluate((element, value) => {
      element.style.width = `${value}px`;
      element.style.flex = "none";
    }, width);
    await expect.poll(() => panel.root.evaluate((element) => {
      const stage = element.shadowRoot?.querySelector(".stage")?.getBoundingClientRect();
      const buttons = Array.from(element.shadowRoot?.querySelectorAll(
        ":is([part=history-file-toolbar], [part=top-row]) button:not([role^=menuitem])"
      ) ?? []);

      return stage !== undefined && buttons.length > 0 && buttons.every((button) => {
        const box = button.getBoundingClientRect();

        return box.width > 0 && box.left >= stage.left + 7 &&
          box.right <= stage.right - 7 && box.bottom <= stage.bottom;
      });
    })).toBe(true);
    await normalMap.normalView.click();
    await expect(normalMap.normalView).toHaveAttribute("aria-checked", "true");
    await normalMap.albedoView.click();

    await viewOptions.trigger.click();
    await expect(viewOptions.labels).toBeVisible();
    const trigger = await measureBox(viewOptions.trigger);
    expect((await measureBox(viewOptions.menu)).y)
      .toBeGreaterThanOrEqual(trigger.y + trigger.height);
    await viewOptions.labels.press("Escape");
  }
});

test("export menu highlights the hovered and keyboard-focused row", async({ panel, page }) => {
  const { normalMap } = panel;
  const albedo = normalMap.exportItem("Albedo texture");
  const opengl = normalMap.exportItem("Normal map — OpenGL (Y+)");
  const directx = normalMap.exportItem("Normal map — DirectX (Y-)");
  await normalMap.enable();

  for (const theme of ["light", "dark"] as const) {
    await panel.root.evaluate((element: PixelDrawPanel, value) => {
      element.theme = value;
    }, theme);
    await normalMap.exportMenu.click();
    const idle = await opengl.evaluate((element) => getComputedStyle(element).backgroundColor);

    await opengl.hover();
    await expect(opengl).not.toHaveCSS("background-color", idle);
    await directx.hover();
    await expect(opengl).toHaveCSS("background-color", idle);
    await expect(directx).not.toHaveCSS("background-color", idle);

    await normalMap.exportMenu.hover();
    await albedo.focus();
    await page.keyboard.press("Tab");
    await expect(opengl).toBeFocused();
    await expect(opengl).not.toHaveCSS("background-color", idle);
    await page.keyboard.press("Escape");
    await expect(opengl).toBeHidden();
  }
});

test.describe("3D preview", () => {
  test.use({ editor: playground({ runtime: true }) });

  test("applies the normal map while it is enabled", async({ panel, page }) => {
    const { normalMap } = panel;
    function previewNormalMaps(): Promise<boolean[]> {
      return page.evaluate(() => {
        const meshes = window.pixelArtEditor?.preview?.scene.meshes ?? [];

        return meshes.map((mesh) => {
          const { material } = mesh as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

          return material.normalMap !== null;
        });
      });
    }
    await panel.uv.addRegion({ x: 0, y: 0, width: 16, height: 16 });
    await expect.poll(previewNormalMaps).toEqual([false]);

    await normalMap.enable();
    await expect.poll(previewNormalMaps).toEqual([true]);

    await normalMap.enableBox.uncheck();
    await expect.poll(previewNormalMaps).toEqual([false]);
  });
});
