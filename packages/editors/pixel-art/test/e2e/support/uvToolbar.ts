// Import Third-party Dependencies
import type { Locator } from "@playwright/test";
import type {
  SelectionRect,
  UVRegionState
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { canvasManager } from "./canvasManager.ts";

export class UvToolbar {
  readonly root: Locator;
  readonly createCube: Locator;
  readonly createRamp: Locator;
  readonly stateMenu: Locator;
  readonly stateOptions: Locator;
  readonly rotateClockwise: Locator;
  readonly delete: Locator;
  readonly #panel: Locator;

  constructor(
    panel: Locator
  ) {
    this.#panel = panel;
    this.root = panel.locator("[part=uv-toolbar]");
    this.createCube = panel.getByRole("button", { name: "Create cube" });
    this.createRamp = panel.getByRole("button", { name: "Create ramp" });
    this.stateMenu = panel.getByRole("button", { name: /^Region state: / });
    this.stateOptions = panel.getByRole("menuitem", {
      name: /^(Stacked|Unfolded|Free)$/
    });
    this.rotateClockwise = panel.getByRole("button", {
      name: /^Rotate .* clockwise$/
    });
    this.delete = this.root.getByRole("button", { name: "Delete" });
  }

  async changeState(
    state: UVRegionState
  ): Promise<void> {
    await this.stateMenu.click();
    await this.#panel.locator(`[part=uv-${state}-button]`).click();
  }

  async addRegion(
    rect: SelectionRect
  ): Promise<void> {
    const manager = await canvasManager(this.#panel);
    await manager.evaluate((canvas, regionRect) => void canvas.uv.restore({
      id: "e2e-region",
      color: "#00ffff",
      state: "stacked",
      rect: regionRect
    }), rect);
  }

  async regions() {
    const manager = await canvasManager(this.#panel);

    return manager.evaluate(({ uv }) => Array.from(uv.regions, (region) => region.toJSON()));
  }
}
