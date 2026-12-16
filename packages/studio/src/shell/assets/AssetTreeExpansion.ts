// Import Internal Dependencies
import type { AssetPath } from "../../catalog/AssetPath.ts";
import {
  AssetTreeModel,
  folderNodeId
} from "../../catalog/AssetTreeModel.ts";
import type { CatalogLayout } from "../../catalog/CatalogLayout.ts";
import { CollapsedFolders } from "../../catalog/CollapsedFolders.ts";
import type { BrowserState } from "../../browser/BrowserState.ts";

export interface AssetTreeExpansionOptions {
  browserState: Pick<BrowserState, "collapsedFolders">;
  onChange: () => void;
}

export class AssetTreeExpansion {
  #browserState: AssetTreeExpansionOptions["browserState"];
  #onChange: () => void;
  #collapsed: CollapsedFolders;
  #model = AssetTreeModel.EMPTY;
  #expandedIds: readonly string[] = [];

  constructor(
    options: AssetTreeExpansionOptions
  ) {
    this.#browserState = options.browserState;
    this.#onChange = options.onChange;
    this.#collapsed = new CollapsedFolders(
      options.browserState.collapsedFolders
    );
  }

  get expandedIds(): readonly string[] {
    return this.#expandedIds;
  }

  toggle(
    nodeId: string,
    expanded?: boolean
  ): void {
    const folder = this.#model.node(nodeId)?.data;
    if (folder?.type !== "folder") {
      return;
    }

    const expands = expanded ?? this.#collapsed.has(folder.path);
    this.#change(
      expands ?
        this.#collapsed.expand([folder.path]) :
        this.#collapsed.collapse([folder.path])
    );
  }

  expandAll(): void {
    this.#change(this.#collapsed.expand(this.#model.folders()));
  }

  collapseAll(): void {
    this.#change(this.#collapsed.collapse(this.#model.folders()));
  }

  reveal(
    folder: AssetPath
  ): void {
    this.#change(this.#collapsed.reveal(folder));
  }

  follow(
    from: AssetPath,
    to: AssetPath
  ): void {
    this.#change(this.#collapsed.follow(from, to));
  }

  show(
    model: AssetTreeModel,
    before: CatalogLayout,
    after: CatalogLayout
  ): void {
    this.#model = model;
    this.#apply(this.#collapsed.forgetRemoved(before, after));
  }

  #change(
    collapsed: CollapsedFolders
  ): void {
    this.#apply(collapsed);
    this.#onChange();
  }

  #apply(
    collapsed: CollapsedFolders
  ): void {
    if (collapsed !== this.#collapsed) {
      this.#collapsed = collapsed;
      this.#browserState.collapsedFolders = collapsed.paths;
    }
    this.#expandedIds = [...this.#model.folders()]
      .filter((folder) => !collapsed.has(folder))
      .map(folderNodeId);
  }
}
