// Import Third-party Dependencies
import type { Locator } from "@playwright/test";
import type { Mode } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { canvasManager } from "./canvasManager.ts";

// CONSTANTS
const kModeLabel: Record<Mode, string> = {
  move: "Move",
  paint: "Paint",
  erase: "Erase",
  fill: "Fill",
  select: "Select",
  uv: "UV"
};

export class ModeRail {
  readonly clipBadge: Locator;
  readonly flyouts: Locator;
  readonly brushSize: Locator;
  readonly #panel: Locator;

  constructor(
    panel: Locator
  ) {
    this.#panel = panel;
    this.clipBadge = panel.locator("mode-rail [part=uv-clip-badge]");
    this.flyouts = panel.locator("mode-rail .rail-flyout");
    this.brushSize = panel.locator(".tool-option-overlay input[type=range]");
  }

  button(
    mode: Mode
  ): Locator {
    return this.option(kModeLabel[mode]);
  }

  option(
    name: string
  ): Locator {
    return this.#panel.getByRole("button", {
      name,
      exact: true
    });
  }

  async select(
    mode: Mode
  ): Promise<void> {
    await this.button(mode).click();
  }

  async pick(
    mode: Mode,
    option: string
  ): Promise<void> {
    await this.#panel.page().mouse.move(0, 0);
    await this.button(mode).hover();
    await this.option(option).click();
  }

  async resizeBrush(
    size: number
  ): Promise<void> {
    await this.brushSize.fill(String(size));
  }

  async active(): Promise<Mode> {
    const manager = await canvasManager(this.#panel);

    return manager.evaluate((canvas) => canvas.mode);
  }
}
