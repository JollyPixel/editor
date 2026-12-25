// Import Internal Dependencies
import {
  test,
  expect,
  playground
} from "./fixtures.ts";
import { pngFile } from "./support/files.ts";

test("the mode, the docked picker and each UV visibility survive a reload", async({ panel }) => {
  const { colors, modes, viewOptions } = panel;
  await expect(colors.dockToggle).toHaveAttribute("aria-pressed", "false");

  for (const [mode, docked, view] of [
    ["fill", true, { all: true, labels: false, size: true }],
    ["uv", false, { all: false, labels: true, size: false }]
  ] as const) {
    await colors.toggleDock();
    await viewOptions.apply(view);
    await modes.select(mode);
    await panel.reload();

    expect(await modes.active()).toBe(mode);
    await expect(colors.dockToggle).toHaveAttribute("aria-pressed", String(docked));
    await expect(colors.dock).toBeVisible({ visible: docked });
    await viewOptions.expectState(view);
  }
});

test.describe("import policy add", () => {
  test.use({ editor: playground({ importPolicy: "add" }) });

  test("Import adds a tab without asking, and the mode and visibility follow the active texture", async({
    panel
  }) => {
    const { modes, textures, viewOptions } = panel;
    await viewOptions.apply({ all: true, labels: true });
    await modes.select("fill");

    await panel.import(await pngFile("second.png", { x: 32, y: 32 }));
    await expect(textures.tabs).toHaveText([/.+/, "second"]);
    await expect(panel.importDialog.dialog).toBeHidden();
    expect(await textures.activeState()).toMatchObject({
      mode: "fill",
      size: { x: 32, y: 32 }
    });
    await viewOptions.expectState({ all: true, labels: true });

    await viewOptions.apply({ all: false });
    await textures.tabs.first().click();
    await viewOptions.expectState({ all: false, labels: true });
  });
});
