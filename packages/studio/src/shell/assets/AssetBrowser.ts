// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  query,
  state
} from "lit/decorators.js";
import type { CatalogClient } from "@jolly-pixel/asset-server/client";
import { askImportConflictPolicy } from "@jolly-pixel/editor.host";
import {
  ContextMenuController,
  LazyTemplate,
  MenuSession,
  menuPointBelow,
  type JollyChangeDetail,
  type JollyOption,
  type JollyReparentDetail,
  type MenuEntry,
  type Notifier
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/button-group";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/toolbar";
import "@jolly-pixel/ui/elements/tree";
import { errorMessage } from "@jolly-pixel/utils";
import { pickFiles } from "@jolly-pixel/utils/dom";

// Import Internal Dependencies
import { AssetKindSet } from "../../catalog/AssetKindSet.ts";
import type { AssetOccupant } from "../../catalog/AssetOccupancy.ts";
import type { CatalogPresence } from "../../catalog/CatalogPresence.ts";
import type { AssetPath } from "../../catalog/AssetPath.ts";
import { summarizeSelection } from "../../catalog/AssetSummary.ts";
import { AssetSelection } from "../../catalog/AssetSelection.ts";
import { AssetTreeModel } from "../../catalog/AssetTreeModel.ts";
import type { BrowserState } from "../../browser/BrowserState.ts";
import type { StudioShareLinks } from "../../shares/StudioShareLinks.ts";
import { cardStyles } from "../cardStyles.ts";
import { AssetActions } from "./AssetActions.ts";
import { askConversion } from "./dialogs/askConversion.ts";
import { askLargeFiles } from "./dialogs/askLargeFiles.ts";
import {
  assetOpenEvent,
  type AssetOpenPlace
} from "./assetOpen.ts";
import type { PreviewSource } from "../../preview/protocol.ts";
import { AssetPreviewCache } from "./AssetPreviewCache.ts";
import { previewRevision } from "../../catalog/previewRevision.ts";
import { AssetTreeView } from "./AssetTreeView.ts";
import type {
  AssetDropQuestions,
  KindFilterSource
} from "./AssetTreeViewOptions.ts";
import {
  actionChoices,
  assetMenu,
  isNewAssetAction,
  newAssetKind,
  newAssetMenu,
  offersButton,
  TREE_OPTIONS_MENU,
  type AssetMenuAction
} from "./assetMenu.ts";
import "./AssetDetails.ts";

// CONSTANTS
const kNoKindOptions: readonly JollyOption<string>[] = [];
const kNoExpanded: readonly string[] = [];
const kNoActions = new AssetActions({
  sharing: false,
  can: () => false
});
const kFilesType = "Files";
const kDropQuestions: AssetDropQuestions = {
  conversion: askConversion,
  conflicts: askImportConflictPolicy
};

export interface AssetBrowserOptions {
  catalog: CatalogClient;
  kinds: AssetKindSet;
  kindFilter: KindFilterSource | null;
  presence: CatalogPresence | null;
  shares: StudioShareLinks | null;
  browserState: BrowserState;
  notifications: Notifier;
  previews: PreviewSource;
}

@customElement("asset-browser")
export class AssetBrowser extends LitElement {
  static override styles = [
    cardStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--studio-gutter);
        height: 100%;
        box-sizing: border-box;
      }

      .browser {
        position: relative;
        flex: 1 1 0;
      }

      .browser.dropping {
        box-shadow:
          var(--studio-bevel),
          inset 0 0 0 2px var(--jolly-accent-fill);
      }

      .drop-hint {
        position: absolute;
        inset-inline: var(--jolly-space-2);
        bottom: var(--jolly-space-2);
        padding: var(--jolly-space-1) var(--jolly-space-2);
        overflow: hidden;
        border-radius: var(--jolly-radius-sm);
        background: var(--jolly-accent-fill);
        color: var(--jolly-text-on-fill);
        text-align: center;
        text-overflow: ellipsis;
        white-space: nowrap;
        pointer-events: none;
      }

      .browser .card-head {
        align-items: flex-end;
        padding: var(--jolly-space-1) var(--jolly-space-2) 0;
        border-block-end: 1px solid
          color-mix(in oklab, var(--jolly-border) 70%, transparent);
      }

      .kinds {
        flex: 1;

        --jolly-field-inset-start: 0px;
        --jolly-control-height: 32px;
        --jolly-icon-size: 24px;
      }

      jolly-toolbar {
        padding: var(--jolly-space-1) var(--jolly-space-2);

        --jolly-control-bg: transparent;
        --jolly-invalid-bg: transparent;
        --jolly-icon-button-size: 26px;
        --jolly-control-height: 26px;
      }

      .pending .card-head > *,
      .pending jolly-toolbar > * {
        visibility: hidden;
      }

      jolly-toolbar [data-action="rename"] {
        margin-inline-start: auto;
      }

      jolly-tree {
        flex: 1 1 0;
        min-height: 0;
        padding: var(--jolly-space-1) var(--jolly-space-1) 0;

        --jolly-tree-icon-size: 16px;
      }

      asset-details {
        flex: 0 0 auto;
      }

      asset-companions-dialog,
      asset-delete-dialog,
      asset-duplicate-dialog,
      asset-share-dialog {
        position: absolute;
      }
    `
  ];

  @property({ attribute: false })
  declare options: AssetBrowserOptions | null;

  @query("jolly-tree")
  declare _tree: HTMLElementTagNameMap["jolly-tree"] | null;

  @query("jolly-context-menu")
  declare _menu: HTMLElementTagNameMap["jolly-context-menu"];

  @state()
  declare _dropFolder: AssetPath | null;

  #dialogs = new LazyTemplate(this, () => Promise.all([
    import("./dialogs/AssetCompanionsDialog.ts"),
    import("./dialogs/AssetDeleteDialog.ts"),
    import("./dialogs/AssetDuplicateDialog.ts"),
    import("./dialogs/AssetShareDialog.ts")
  ]));
  #view: AssetTreeView | null = null;
  #previews: AssetPreviewCache | null = null;
  #bound: AssetBrowserOptions | null = null;
  #menu = new ContextMenuController(
    () => this._menu,
    (id) => {
      const target = this.#selection(id === null ? [] : undefined);

      return this.#assetSession(target, assetMenu(
        target,
        this.#kinds,
        this.#view?.actions ?? kNoActions
      ));
    }
  );

  constructor() {
    super();
    this.options = null;
    this._dropFolder = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#bind();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#bind();
  }

  protected override willUpdate(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("options")) {
      this.#bind();
    }
    this.#view?.refresh();
  }

  override render(): TemplateResult {
    const view = this.#view;
    const selection = this.#selection();

    const dropFolder = this._dropFolder;

    return html`
      <div
        class="card browser ${view === null ? "pending" : ""} ${dropFolder === null ? "" : "dropping"}"
        @dragover=${this.#onDragOver}
        @dragleave=${this.#onDragLeave}
        @drop=${this.#onDrop}
      >
        <div class="card-head">
          <jolly-button-group
            class="kinds"
            icon-only
            layout="strip"
            aria-label="Asset kind"
            .options=${view?.kindOptions ?? kNoKindOptions}
            .value=${view?.kind ?? ""}
            @jolly-change=${this.#onKindChange}
          ></jolly-button-group>
        </div>
        <jolly-toolbar label="Asset actions">
          <jolly-button
            icon="plus"
            icon-only
            label="New asset"
            title="New asset"
            ?disabled=${this.#kinds.entries.length === 0 || !(view?.actions.canCreate ?? false)}
            @click=${this.#openNewAssetMenu}
          ></jolly-button>
          ${(view?.actions ?? kNoActions).buttons().map((button) => html`
            <jolly-button
              data-action=${button.id}
              icon=${button.icon}
              icon-only
              variant=${button.intent ?? nothing}
              label=${button.label}
              title=${button.title}
              ?disabled=${view === null || !offersButton(button.id, selection, this.#kinds, view.actions)}
              @click=${this.#onActionClick}
            ></jolly-button>
          `)}
          <jolly-button
            icon="more"
            icon-only
            label="Tree options"
            title="Tree options"
            aria-haspopup="menu"
            ?disabled=${view === null}
            @click=${this.#openTreeMenu}
          ></jolly-button>
        </jolly-toolbar>
        <jolly-tree
          virtual
          multiple
          renamable
          reorderable
          row-drag
          indent-guides
          toggle-style="box"
          reserve-toggle="tree"
          activate-on-double-click
          .nodes=${view?.nodes ?? AssetTreeModel.EMPTY.nodes}
          .expanded=${view?.expansion.expandedIds ?? kNoExpanded}
          .selected=${view?.selected ?? []}
          .acceptDrop=${this.#acceptDrop}
          @jolly-select=${this.#onSelect}
          @jolly-toggle-expand=${this.#onToggleExpand}
          @jolly-activate=${this.#onActivate}
          @jolly-rename=${this.#onRename}
          @jolly-rename-end=${this.#onRenameEnd}
          @jolly-reparent=${this.#onReparent}
          @jolly-context-request=${this.#menu.onContextRequest}
          @keydown=${this.#onKeyDown}
        ></jolly-tree>
        ${dropFolder === null ? nothing : html`
          <div class="drop-hint">Drop to add to ${dropFolder.isRoot ?
            "the project root" :
            `"${dropFolder}"`}</div>
        `}
      </div>
      <asset-details
        class="card"
        ?pending=${view === null}
        .summary=${summarizeSelection(
          selection,
          this.#kinds,
          (assetId) => (this.#bound === null ?
            undefined :
            previewRevision(this.#bound.catalog, assetId))
        )}
        .previews=${this.#previews}
        .occupants=${this.#selectedOccupants(selection)}
      ></asset-details>
      <jolly-context-menu
        label="Asset actions"
        @jolly-context-action=${this.#menu.onContextAction}
      ></jolly-context-menu>
      ${this.#dialogs.render(() => html`
        <asset-companions-dialog></asset-companions-dialog>
        <asset-delete-dialog></asset-delete-dialog>
        <asset-duplicate-dialog></asset-duplicate-dialog>
        <asset-share-dialog></asset-share-dialog>
      `)}
    `;
  }

  get #kinds(): AssetKindSet {
    return this.options?.kinds ?? AssetKindSet.EMPTY;
  }

  #bind(): void {
    const options = this.isConnected ? this.options : null;
    if (options === this.#bound) {
      return;
    }

    this.#view?.dispose();
    this.#previews?.dispose();
    this.#bound = options;
    this.#previews = options === null ?
      null :
      new AssetPreviewCache({
        server: options.catalog,
        frame: options.previews
      });
    const shares = options?.shares ?? null;
    this.#view = options === null ? null : new AssetTreeView({
      catalog: options.catalog,
      kinds: options.kinds,
      kindFilter: options.kindFilter,
      presence: options.presence,
      browserState: options.browserState,
      prompts: {
        open: (assetId, place) => this.#open(assetId, place),
        rename: (nodeId) => this._tree?.beginRename(nodeId),
        share: shares === null ? null : (asset) => {
          void this.#dialogs.query("asset-share-dialog").then(
            (dialog) => dialog.open(asset, shares, options.catalog),
            this.#dialogFailed
          );
        },
        confirmDelete: (deletion, occupancy) => this.#ask(
          "asset-delete-dialog",
          (dialog) => dialog.open({
            deletion,
            occupancy
          })
        ),
        chooseCompanions: (choice) => this.#ask(
          "asset-companions-dialog",
          (dialog) => dialog.open(choice)
        ),
        chooseCopies: (asset, companions) => this.#ask(
          "asset-duplicate-dialog",
          (dialog) => dialog.open({
            asset,
            companions,
            kinds: options.kinds
          })
        ),
        confirmLargeFiles: askLargeFiles,
        pickFile: (accept) => this.#pickFile(accept)
      },
      notifications: options.notifications,
      onChange: () => this.requestUpdate(),
      onCreated: (nodeId) => {
        void this.#afterRender((tree) => {
          if (!tree.beginRename(nodeId)) {
            void this.#view?.endRename(nodeId, null);
          }
        });
      },
      onRevealed: (nodeId) => {
        void this.#afterRender((tree) => tree.reveal(nodeId));
      }
    });
    this.requestUpdate();
  }

  #selection(
    nodeIds?: Iterable<string>
  ): AssetSelection {
    return this.#view?.selection(nodeIds) ??
      new AssetSelection(AssetTreeModel.EMPTY, []);
  }

  #selectedOccupants(
    selection: AssetSelection
  ): readonly AssetOccupant[] {
    const { asset } = selection;

    return asset === null || this.#view === null ?
      [] :
      this.#view.visibleOccupancy.occupants(asset.id);
  }

  #open(
    assetId: string,
    place: AssetOpenPlace = "tab"
  ): void {
    this.dispatchEvent(assetOpenEvent(assetId, { place }));
  }

  async #afterRender(
    action: (tree: HTMLElementTagNameMap["jolly-tree"]) => void
  ): Promise<void> {
    await this.updateComplete;
    await this._tree?.updateComplete;
    if (this._tree !== null) {
      action(this._tree);
    }
  }

  #ask<
    TTag extends keyof HTMLElementTagNameMap,
    TAnswer
  >(
    tag: TTag,
    open: (dialog: HTMLElementTagNameMap[TTag]) => Promise<TAnswer | null>
  ): Promise<TAnswer | null> {
    return this.#dialogs.query(tag).then(open, (error: unknown) => {
      this.#dialogFailed(error);

      return null;
    });
  }

  readonly #dialogFailed = (
    error: unknown
  ): void => {
    this.#bound?.notifications.notify({
      tone: "error",
      title: `The dialog failed to load: ${errorMessage(error)}`
    });
  };

  readonly #onKindChange = (
    event: CustomEvent<JollyChangeDetail<string>>
  ): void => {
    this.#view?.filter(event.detail.value);
  };

  readonly #onActionClick = (
    event: MouseEvent
  ): void => {
    const view = this.#view;
    const { currentTarget } = event;
    if (view === null || !(currentTarget instanceof HTMLElement)) {
      return;
    }

    const { action } = currentTarget.dataset;
    if (action === undefined || !view.actions.offers(action)) {
      return;
    }

    const target = this.#selection();
    const choices = actionChoices(action, target, this.#kinds, view.actions);
    if (choices === null) {
      view.run(action);
    }
    else {
      this.#menu.open(
        this.#assetSession(target, choices),
        menuPointBelow(event)
      );
    }
  };

  async #pickFile(
    accept: readonly string[]
  ): Promise<File | null> {
    const [file] = await pickFiles({
      accept: accept.join(",")
    });

    return file ?? null;
  }

  readonly #acceptDrop = (
    detail: JollyReparentDetail
  ): boolean => this.#view?.acceptsDrop(detail) ?? false;

  #dropFolderAt(
    event: DragEvent
  ): AssetPath {
    const row = event.composedPath().find(
      (target) => target instanceof HTMLElement &&
        target.getAttribute("role") === "treeitem"
    );
    const nodeId = row instanceof HTMLElement ? row.dataset.id : undefined;

    return this.#selection(nodeId === undefined ? [] : [nodeId]).folder;
  }

  readonly #onDragOver = (
    event: DragEvent
  ): void => {
    const transfer = event.dataTransfer;
    if (
      this.#view === null ||
      !transfer?.types.includes(kFilesType) ||
      !this.#view.actions.canCreate
    ) {
      return;
    }

    event.preventDefault();
    transfer.dropEffect = "copy";
    const folder = this.#dropFolderAt(event);
    if (this._dropFolder === null || !this._dropFolder.equals(folder)) {
      this._dropFolder = folder;
    }
  };

  readonly #onDragLeave = (
    event: DragEvent
  ): void => {
    const card = event.currentTarget;
    const next = event.relatedTarget;
    if (
      !(card instanceof Node) ||
      !(next instanceof Node) ||
      !card.contains(next)
    ) {
      this._dropFolder = null;
    }
  };

  readonly #onDrop = (
    event: DragEvent
  ): void => {
    const view = this.#view;
    const files = [...event.dataTransfer?.files ?? []];
    this._dropFolder = null;
    if (view === null || files.length === 0) {
      return;
    }

    event.preventDefault();
    void view.importFiles(this.#dropFolderAt(event), files, kDropQuestions);
  };

  readonly #onSelect = (
    event: HTMLElementEventMap["jolly-select"]
  ): void => {
    this.#view?.select(event.detail.selected);
  };

  readonly #onToggleExpand = (
    event: HTMLElementEventMap["jolly-toggle-expand"]
  ): void => {
    this.#view?.expansion.toggle(event.detail.id, event.detail.expanded);
  };

  readonly #onActivate = (
    event: HTMLElementEventMap["jolly-activate"]
  ): void => {
    const nodeId = event.detail.id;
    const data = this.#view?.model.node(nodeId)?.data;
    if (data?.type === "folder") {
      this.#view?.expansion.toggle(nodeId);
    }
    else if (data?.type === "asset") {
      this.#open(data.id, event.detail.shiftKey ? "window" : "tab");
    }
  };

  readonly #onRename = (
    event: HTMLElementEventMap["jolly-rename"]
  ): void => {
    void this.#view?.rename(event.detail.id, event.detail.name);
  };

  readonly #onRenameEnd = (
    event: HTMLElementEventMap["jolly-rename-end"]
  ): void => {
    void this.#view?.endRename(event.detail.id, event.detail.name);
  };

  readonly #onReparent = (
    event: HTMLElementEventMap["jolly-reparent"]
  ): void => {
    void this.#view?.move(event.detail);
  };

  readonly #onKeyDown = (
    event: KeyboardEvent
  ): void => {
    if (event.key === "Delete") {
      event.preventDefault();
      this.#view?.run("delete");
    }
  };

  #assetSession(
    target: AssetSelection,
    entries: readonly MenuEntry<AssetMenuAction>[]
  ): MenuSession {
    return MenuSession.from(entries, (action) => {
      if (isNewAssetAction(action)) {
        this.#view?.createAsset(
          newAssetKind(action),
          this.#selection(target.nodeIds).folder
        );
      }
      else {
        this.#view?.run(action, target.nodeIds);
      }
    });
  }

  readonly #openNewAssetMenu = (
    event: MouseEvent
  ): void => {
    this.#menu.open(
      this.#assetSession(this.#selection(), newAssetMenu(this.#kinds)),
      menuPointBelow(event)
    );
  };

  readonly #openTreeMenu = (
    event: MouseEvent
  ): void => {
    const session = MenuSession.from(TREE_OPTIONS_MENU, (action) => {
      switch (action) {
        case "expand-all":
          this.#view?.expansion.expandAll();
          break;
        case "collapse-all":
          this.#view?.expansion.collapseAll();
          break;
        default:
          action satisfies never;
      }
    });
    this.#menu.open(session, menuPointBelow(event));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "asset-browser": AssetBrowser;
  }
}
