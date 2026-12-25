// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";

// Import Internal Dependencies
import { canvasManager } from "./canvasManager.ts";
import type { PixelDrawPanel } from "../../../src/index.ts";

export class TextureTabs {
  readonly strip: Locator;
  readonly tabs: Locator;
  readonly #panel: Locator;

  constructor(
    panel: Locator
  ) {
    this.#panel = panel;
    this.strip = panel.locator("jolly-tabs");
    this.tabs = panel.getByRole("tab");
  }

  closeButton(
    name: string
  ): Locator {
    return this.#panel.getByRole("button", { name: `Close ${name}` });
  }

  async activeState() {
    const manager = await canvasManager(this.#panel);

    return this.#panel.evaluate((element: PixelDrawPanel, canvas) => {
      return {
        activeTextureId: element.activeTextureId,
        textureIds: element.textures.map((texture) => texture.id),
        size: canvas.textureSize,
        mode: canvas.mode,
        camera: { ...canvas.viewport.camera },
        canUndo: canvas.canUndo()
      };
    }, manager);
  }
}

export class ImportDialog {
  readonly dialog: Locator;
  readonly addAsNew: Locator;
  readonly replaceCurrent: Locator;
  readonly cancel: Locator;
  readonly uvSize: Locator;

  constructor(
    page: Page
  ) {
    this.dialog = page.locator("import-texture-dialog").getByRole("dialog");
    this.addAsNew = page.getByRole("button", { name: "Add as new" });
    this.replaceCurrent = page.getByRole("button", { name: "Replace current" });
    this.cancel = page.getByRole("button", { name: "Cancel" });
    this.uvSize = page.locator("[part=import-uv-size] select");
  }
}
