// Import Third-party Dependencies
import type { Locator } from "@playwright/test";

// Import Internal Dependencies
import { canvasManager } from "./canvasManager.ts";

export class NormalMapDock {
  readonly root: Locator;
  readonly toggle: Locator;
  readonly enableBox: Locator;
  readonly views: Locator;
  readonly normalView: Locator;
  readonly albedoView: Locator;
  readonly exportMenu: Locator;
  readonly override: Locator;
  readonly #panel: Locator;

  constructor(
    panel: Locator
  ) {
    this.#panel = panel;
    this.root = panel.locator("normal-map-dock");
    this.toggle = panel.getByRole("button", { name: "Normal map settings" });
    this.enableBox = this.root.locator("[part=normal-map-enable] input");
    this.views = panel.getByRole("radiogroup", { name: "Texture view" });
    this.normalView = this.views.getByRole("radio", { name: "Normal" });
    this.albedoView = this.views.getByRole("radio", { name: "Albedo" });
    this.exportMenu = panel.getByRole("button", { name: "Export textures" });
    this.override = panel.getByRole("button", { name: "Override normal map" });
  }

  exportItem(
    name: string
  ): Locator {
    return this.#panel.getByRole("menuitem", { name });
  }

  async enable(): Promise<void> {
    await this.toggle.click();
    await this.enableBox.check();
  }

  async state() {
    const manager = await canvasManager(this.#panel);

    return manager.evaluate((canvas) => {
      return {
        view: canvas.textureView,
        mode: canvas.mode,
        config: canvas.document.normalMap?.toJSON() ?? null
      };
    });
  }
}
