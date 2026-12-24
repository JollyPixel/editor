// Import Third-party Dependencies
import {
  expect,
  type Locator,
  type Page
} from "@playwright/test";
import {
  buttonGroup,
  selectField,
  treeRow
} from "@jolly-pixel/e2e";

// Import Internal Dependencies
import { AssetShareDialog } from "./shares.ts";

// CONSTANTS
export const MAP = "overworld.voxelmap.json";
export const MODEL = "model.voxelmodel.json";
export const TEXTURE = "model.pixelart";
export const README = "README.md";
export const SEED_ROW_COUNT = 7;

export class AssetMenu {
  readonly root: Locator;

  constructor(
    page: Page
  ) {
    this.root = page.getByRole("menu", { name: "Asset actions" });
  }

  item(
    name: string
  ): Locator {
    return this.root.getByRole("menuitem", {
      name,
      exact: true
    });
  }
}

export class AssetDeleteDialog {
  readonly root: Locator;
  readonly companions: Locator;
  readonly deleteButton: Locator;

  constructor(
    page: Page
  ) {
    this.root = page.locator("asset-delete-dialog");
    this.companions = this.root.getByRole("checkbox");
    this.deleteButton = this.root.getByRole("button", {
      name: "Delete",
      exact: true
    });
  }
}

export class AssetBrowser {
  readonly root: Locator;
  readonly tree: Locator;
  readonly rows: Locator;
  readonly renameField: Locator;
  readonly preview: Locator;
  readonly menu: AssetMenu;
  readonly deleteDialog: AssetDeleteDialog;
  readonly shareDialog: AssetShareDialog;
  readonly #page: Page;

  constructor(
    page: Page
  ) {
    this.#page = page;
    this.root = page.locator("asset-browser");
    this.tree = this.root.locator("jolly-tree");
    this.rows = this.tree.getByRole("treeitem");
    this.renameField = this.root.getByRole("textbox", { name: "Rename" });
    this.preview = this.root.locator("asset-preview");
    this.menu = new AssetMenu(page);
    this.deleteDialog = new AssetDeleteDialog(page);
    this.shareDialog = new AssetShareDialog(page);
  }

  row(
    name: string
  ): Locator {
    return treeRow(this.#page, name);
  }

  action(
    name: string
  ): Locator {
    return this.root.getByRole("button", { name });
  }

  async expectSeeded(): Promise<void> {
    await expect(this.rows).toHaveCount(SEED_ROW_COUNT);
  }

  async select(
    ...names: string[]
  ): Promise<void> {
    const [first, ...others] = names;
    await this.row(first).click();
    for (const name of others) {
      await this.row(name).click({ modifiers: ["ControlOrMeta"] });
    }
  }

  async open(
    name: string
  ): Promise<void> {
    await this.row(name).dblclick();
  }

  async rename(
    name: string
  ): Promise<void> {
    await this.renameField.fill(name);
    await this.renameField.press("Enter");
  }

  async createAsset(
    kind: string
  ): Promise<void> {
    await this.action("New asset").click();
    await this.menu.item(kind).click();
  }

  async expectCreated(
    name: string
  ): Promise<void> {
    const busy = this.rows.and(this.tree.locator("[aria-busy=true]"));
    await expect(this.row(name).and(this.tree.locator(":not([aria-busy])"))).toBeVisible();
    await expect(busy).toHaveCount(0);
  }

  async confirmCompanions(
    heading: string,
    existing: Readonly<Record<string, string>> = {}
  ): Promise<void> {
    await expect(this.#page.getByRole("dialog", { name: heading })).toBeVisible();
    const form = this.#page.locator("asset-companions-dialog");
    for (const [kind, path] of Object.entries(existing)) {
      await buttonGroup(form, kind)
        .getByRole("radio", { name: "Existing", exact: true })
        .click();
      await selectField(form, "Asset").selectOption({ label: path });
    }
    await form.getByRole("button", { name: "Create" }).click();
  }
}
