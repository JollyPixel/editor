// Import Third-party Dependencies
import type { IconName } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { AssetPath } from "./AssetPath.ts";
import {
  folderNodeId,
  type AssetTreeModel,
  type AssetTreeNode
} from "./AssetTreeModel.ts";

// CONSTANTS
const kPendingNodePrefix = "pending:";

interface PendingRow {
  readonly folderId: string;
  readonly node: AssetTreeNode;
}

export type AssetDraftWrite = (
  path: AssetPath
) => Promise<string | null>;

export interface AssetDraftInit {
  readonly path: AssetPath;
  readonly kind: string;
  readonly icon: IconName;
  readonly status: string;

  prepare(
    model: AssetTreeModel
  ): Promise<AssetDraftWrite | null>;
}

export interface AssetDraft extends AssetDraftInit {
  readonly rowId: string;
}

export class PendingAssets {
  #entries = new Map<string, PendingRow>();
  #draft: AssetDraft | null = null;
  #count = 0;

  get rows(): ReadonlyMap<string, readonly AssetTreeNode[]> {
    const rows = new Map<string, AssetTreeNode[]>();
    for (const { folderId, node } of this.#entries.values()) {
      rows.set(folderId, [...rows.get(folderId) ?? [], node]);
    }

    return rows;
  }

  add(
    path: AssetPath,
    status: string
  ): string {
    return this.#insert(path, {
      renamable: false,
      pending: status
    });
  }

  draft(
    init: AssetDraftInit
  ): string {
    if (this.#draft !== null) {
      this.remove(this.#draft.rowId);
    }
    const rowId = this.#insert(init.path, {
      icon: init.icon,
      renamable: true
    });
    this.#draft = {
      ...init,
      rowId
    };

    return rowId;
  }

  takeDraft(
    rowId: string
  ): AssetDraft | null {
    const draft = this.#draft;
    if (draft?.rowId !== rowId) {
      return null;
    }

    this.remove(rowId);
    this.#draft = null;

    return draft;
  }

  remove(
    rowId: string
  ): void {
    this.#entries.delete(rowId);
  }

  #insert(
    path: AssetPath,
    row: Omit<AssetTreeNode, "id" | "label">
  ): string {
    const id = `${kPendingNodePrefix}${++this.#count}`;
    this.#entries.set(id, {
      folderId: folderNodeId(path.parent),
      node: {
        ...row,
        id,
        label: path.name
      }
    });

    return id;
  }
}
