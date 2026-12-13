// Import Third-party Dependencies
import type { Page } from "@playwright/test";

export class MapWorld {
  readonly #page: Page;

  constructor(
    page: Page
  ) {
    this.#page = page;
  }

  voxelCount(): Promise<number> {
    return this.#page.evaluate(() => {
      const editor = window.voxelMapEditor;
      if (editor === undefined) {
        throw new Error("The voxel-map editor is not mounted.");
      }

      return editor.editing.view.document.world.voxelCount;
    });
  }
}
