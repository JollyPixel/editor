// Import Third-party Dependencies
import {
  expect,
  type Locator
} from "@playwright/test";
import type {
  BrushColorSlot,
  RGBA8
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { canvasManager } from "./canvasManager.ts";

export type BrushColors = Record<BrushColorSlot, string>;

export class ColorPicker {
  readonly root: Locator;
  readonly hex: Locator;
  readonly area: Locator;

  constructor(
    root: Locator
  ) {
    this.root = root;
    this.hex = root.locator("input.hex");
    this.area = root.getByRole("group", { name: "Saturation and value" });
  }

  async commit(
    hex: string
  ): Promise<void> {
    await this.hex.fill(hex);
    await this.hex.press("Enter");
  }
}

export class ColorControls {
  readonly dockToggle: Locator;
  readonly dock: Locator;
  readonly dockedPicker: ColorPicker;
  readonly foreground: Locator;
  readonly background: Locator;
  readonly backgroundSwatch: Locator;
  readonly swap: Locator;
  readonly grid: Locator;
  readonly popoverDialog: Locator;
  readonly slotDialog: Locator;
  readonly popoverPicker: ColorPicker;
  readonly #panel: Locator;

  constructor(
    panel: Locator
  ) {
    this.#panel = panel;
    this.dockToggle = panel.getByRole("button", { name: "Docked color picker" });
    this.dock = panel.locator("color-dock");
    this.dockedPicker = new ColorPicker(
      panel.locator("color-dock > jolly-color-picker")
    );
    this.foreground = panel.locator("color-swatch.fg button");
    this.backgroundSwatch = panel.locator("color-swatch.bg");
    this.background = this.backgroundSwatch.locator("button");
    this.swap = panel.locator("color-picker-rail .swap-btn");
    this.grid = panel.locator("color-palette-grid");
    const popover = panel.locator("color-picker-popover");
    this.popoverDialog = popover.getByRole("dialog");
    this.slotDialog = popover.getByRole("dialog", { name: "Edit palette color" });
    this.popoverPicker = new ColorPicker(
      popover.locator("jolly-color-picker")
    );
  }

  paletteTool(
    name: string
  ): Locator {
    return this.dock
      .getByRole("toolbar", { name: "Palette" })
      .getByRole("button", { name });
  }

  slot(
    index: number
  ): Locator {
    return this.grid.getByRole("button", {
      name: `Palette color ${index}`,
      exact: true
    });
  }

  async toggleDock(): Promise<void> {
    await this.dockToggle.click();
    await this.dock.evaluate(async(element) => {
      await Promise.all(element.getAnimations().map((animation) => animation.finished));
    });
  }

  async assign(
    slot: BrushColorSlot,
    hex: string
  ): Promise<void> {
    const manager = await canvasManager(this.#panel);
    await manager.evaluate(
      ({ brush }, args) => brush[args.slot].set(args.hex, 1),
      { slot, hex }
    );
  }

  async brush(): Promise<BrushColors> {
    const manager = await canvasManager(this.#panel);

    return manager.evaluate(({ brush }) => {
      return {
        primary: brush.primary.asString("hex").toLowerCase(),
        secondary: brush.secondary.asString("hex").toLowerCase()
      };
    });
  }

  async expectBrush(
    primary: string,
    secondary = primary
  ): Promise<void> {
    await expect.poll(() => this.brush()).toEqual({ primary, secondary });
  }

  async paletteColor(
    slot: number
  ): Promise<RGBA8> {
    const manager = await canvasManager(this.#panel);

    return manager.evaluate(
      (canvas, index) => canvas.document.palette.colorAt(index),
      slot - 1
    );
  }
}
