// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyDeclarations,
  type TemplateResult
} from "lit";
import {
  MenuSession,
  SubscriptionController,
  readDetail,
  type ContextMenu,
  type JollyChangeDetail,
  type JollyContextActionDetail,
  type MenuPoint
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { ConnectionStatus } from "../connection/ConnectionStatus.ts";
import type { EditorTags } from "../session/EditorTags.ts";
import type { EditorToolbarSources } from "../session/EditorToolbarSources.ts";
import { assetChoices } from "./assetChoices.ts";
import { ToolbarMenu } from "./ToolbarMenu.ts";
import { versionEntries } from "./versionEntries.ts";
import "./AssetSwitcher.ts";
import "./VersionHistory.ts";
import "./toolbarIcons.ts";

interface ChangeSource {
  on(
    type: "change",
    listener: () => void
  ): void;
  off(
    type: "change",
    listener: () => void
  ): void;
}

export class EditorToolbar extends LitElement {
  static override properties: PropertyDeclarations = {
    busy: { state: true },
    error: { state: true }
  };

  static override styles = css`
    :host {
      display: block;
      position: relative;
      z-index: 1;
      flex: 0 0 auto;
      min-width: 0;
      background: var(--jolly-surface, #20242b);
      box-shadow: var(
        --jolly-editor-toolbar-shadow,
        0 1px 2px -1px light-dark(rgb(0 0 0 / 8%), rgb(0 0 0 / 25%))
      );
      color: var(--jolly-text, #e6e8eb);
      font-family: var(--jolly-font-family, ui-monospace, monospace);
      font-size: var(--jolly-font-size, 11px);
      container-type: inline-size;
    }

    :host([empty]) {
      display: none;
    }

    :host([viewing]) {
      background: color-mix(
        in oklab,
        var(--jolly-warning, #e0a43a) 14%,
        var(--jolly-surface, #20242b)
      );
      box-shadow: inset 0 -1px 0 color-mix(
        in oklab,
        var(--jolly-warning, #e0a43a) 55%,
        transparent
      );
    }

    .bar {
      --jolly-editor-toolbar-control-height: calc(
        var(--jolly-row-height, 20px) +
        var(--jolly-space-1, 4px) -
        var(--jolly-edge-top, var(--jolly-space-1, 4px))
      );

      display: flex;
      box-sizing: border-box;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
      min-height: calc(
        var(--jolly-row-height, 20px) + (2 * var(--jolly-space-1, 4px))
      );
      padding:
        var(--jolly-edge-top, var(--jolly-space-1, 4px))
        var(--jolly-edge-end, var(--jolly-space-1, 4px))
        var(--jolly-space-1, 4px)
        var(--jolly-edge-start, var(--jolly-space-1, 4px));
      overflow: clip;
    }

    jolly-editor-asset-switcher {
      flex: 0 1 auto;
      max-width: 320px;
    }

    .fill {
      display: flex;
      flex: 1 1 0;
      justify-content: flex-end;
      min-width: 0;
    }

    .banner {
      display: flex;
      flex: 0 1 auto;
      align-items: center;
      gap: var(--jolly-space-2, 8px);
      min-width: 0;
    }

    .banner jolly-button {
      --jolly-control-height: var(--jolly-editor-toolbar-control-height);

      flex: none;
    }

    .read-only {
      --jolly-icon-size: 12px;

      display: inline-flex;
      flex: none;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
      color: var(--jolly-warning, #e0a43a);
      font-weight: 600;
      white-space: nowrap;
    }

    .tag {
      flex: none;
      font-weight: 600;
      white-space: nowrap;
    }

    .detail {
      overflow: hidden;
      min-width: 0;
      color: var(--jolly-text-muted, #9aa3b0);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .status {
      display: flex;
      flex: none;
      gap: var(--jolly-space-1, 4px);
    }

    .chip {
      --jolly-icon-size: 12px;

      display: inline-flex;
      box-sizing: border-box;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
      height: var(--jolly-editor-toolbar-control-height);
      padding: 0 var(--jolly-space-2, 8px);
      border-radius: 999px;
      font-weight: 600;
      white-space: nowrap;
    }

    .view-only {
      background: var(--jolly-control-bg, #2a313d);
      color: var(--jolly-text-muted, #9aa3b0);
    }

    .offline {
      background: color-mix(
        in oklab,
        var(--jolly-warning, #e0a43a) 18%,
        transparent
      );
      color: var(--jolly-warning, #e0a43a);
    }

    #more-actions {
      --jolly-control-height: var(--jolly-editor-toolbar-control-height);
      --jolly-icon-button-size: var(--jolly-editor-toolbar-control-height);

      flex: none;
    }

    .error {
      overflow: hidden;
      min-width: 0;
      color: var(--jolly-danger, #e5484d);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    @container (width < 560px) {
      .banner .detail {
        display: none;
      }
    }

    @container (width < 360px) {
      .chip .label,
      .read-only .label {
        display: none;
      }

      .chip {
        padding: 0 var(--jolly-space-1, 4px);
      }
    }
  `;

  declare protected busy: boolean;
  declare protected error: string | null;

  #menu: ToolbarMenu | null = null;
  #menuSession = MenuSession.EMPTY;
  #menuPoint: MenuPoint = {
    x: 0,
    y: 0
  };
  #offline: ConnectionStatus | null = null;
  #viewOnly = false;

  #sources = new SubscriptionController<EditorToolbarSources | null>(
    this,
    (sources) => {
      void sources?.tags?.load().catch((error: unknown) => {
        this.error = errorMessage(error);
      });

      return [
        ...this.#repaintOn(sources?.targets ?? null),
        ...this.#repaintOn(sources?.tags ?? null),
        ...this.#repaintOn(sources?.connectionStatus ?? null),
        ...this.#repaintOn(sources?.access ?? null),
        ...this.#repaintOn(sources?.lantern ?? null)
      ];
    }
  );

  constructor() {
    super();
    this.busy = false;
    this.error = null;
  }

  get sources(): EditorToolbarSources | null {
    return this.#sources.current;
  }

  set sources(
    sources: EditorToolbarSources | null
  ) {
    this.#sources.attach(sources);
  }

  protected override willUpdate(): void {
    const sources = this.sources;
    const {
      targets = null,
      tags = null,
      connectionStatus = null,
      access = null
    } = sources ?? {};
    this.#viewOnly = access?.viewOnly ?? false;
    this.#offline = connectionStatus?.online === false ?
      connectionStatus :
      null;
    this.#menu = sources === null ? null : ToolbarMenu.from(sources);
    this.toggleAttribute("viewing", (tags?.viewing ?? null) !== null);
    this.toggleAttribute(
      "empty",
      targets === null &&
      tags === null &&
      !this.#viewOnly &&
      this.#offline === null &&
      this.#menu === null
    );
  }

  override render(): TemplateResult {
    const { tags = null } = this.sources ?? {};
    const viewing = tags?.viewing ?? null;

    return html`
      <div class="bar">
        ${tags !== null && viewing !== null ?
          this.#renderBanner(tags, viewing) :
          html`${this.#renderSwitcher()}${tags === null ? nothing : this.#renderHistory(tags)}`}
        <span class="fill">${this.error === null ?
          nothing :
          html`<span class="error" role="alert" title=${this.error}>${this.error}</span>`}</span>
        ${this.#renderStatus()}
        ${this.#menu === null ? nothing : this.#renderMenu(this.#menu)}
      </div>
    `;
  }

  #renderSwitcher(): TemplateResult | typeof nothing {
    const targets = this.sources?.targets ?? null;
    if (targets === null) {
      return nothing;
    }

    return html`
      <jolly-editor-asset-switcher
        .choices=${assetChoices(targets)}
        .current=${targets.current}
        ?disabled=${this.busy}
        @jolly-change=${this.#onTargetChange}
      ></jolly-editor-asset-switcher>
    `;
  }

  #renderHistory(
    tags: EditorTags
  ): TemplateResult {
    return html`
      <jolly-editor-version-history
        .entries=${versionEntries(tags)}
        .viewing=${tags.viewing}
        ?can-save=${tags.canTag}
        ?disabled=${this.busy}
        @jolly-change=${this.#onVersionChange}
        @jolly-save=${this.#onSave}
      ></jolly-editor-version-history>
    `;
  }

  #renderBanner(
    tags: EditorTags,
    viewing: string
  ): TemplateResult {
    const entry = versionEntries(tags).find((candidate) => candidate.name === viewing);

    return html`
      <div class="banner">
        <span
          class="read-only"
          title="A saved version cannot be edited"
        ><jolly-icon name="lock"></jolly-icon><span class="label">Read-only</span></span>
        <span class="tag">${entry?.label ?? viewing}</span>
        <span class="detail">${entry?.detail ?? ""}</span>
        <jolly-button
          id="back-to-current"
          icon="close"
          ?disabled=${this.busy}
          @click=${() => void this.#run(() => tags.view(null))}
        >Back to current</jolly-button>
        <jolly-button
          id="restore-version"
          icon="revert"
          variant="accent"
          ?disabled=${this.busy || !tags.canRestore}
          @click=${() => void this.#run(() => this.#restore(tags, viewing))}
        >Restore this version</jolly-button>
        <jolly-button
          id="delete-version"
          icon="version-delete"
          icon-only
          variant="danger"
          label="Delete this version"
          title="Delete this version"
          ?disabled=${this.busy || !tags.canUntag}
          @click=${() => void this.#run(() => tags.delete(viewing))}
        ></jolly-button>
      </div>
    `;
  }

  #renderStatus(): TemplateResult | typeof nothing {
    if (!this.#viewOnly && this.#offline === null) {
      return nothing;
    }

    return html`
      <span class="status">
        ${this.#viewOnly ? this.#renderViewOnly() : nothing}
        ${this.#offline === null ? nothing : this.#renderOffline(this.#offline)}
      </span>
    `;
  }

  #renderViewOnly(): TemplateResult {
    return html`
      <span
        class="chip view-only"
        role="status"
        title="Your role can only view this asset"
      ><jolly-icon name="view-only"></jolly-icon><span class="label">View only</span></span>
    `;
  }

  #renderOffline(
    connection: ConnectionStatus
  ): TemplateResult {
    const title = connection.unsaved ?
      "Your changes are kept in this browser and sent once the server is back" :
      "Reconnecting to the server";

    return html`
      <span
        class="chip offline"
        role="status"
        title=${title}
      ><jolly-icon name="offline"></jolly-icon><span class="label">Offline</span></span>
    `;
  }

  #renderMenu(
    menu: ToolbarMenu
  ): TemplateResult {
    return html`
      <jolly-button
        id="more-actions"
        data-tour="tours"
        icon="more"
        icon-only
        label="More actions"
        title="More actions"
        aria-haspopup="menu"
        ?disabled=${this.busy}
        @click=${(event: MouseEvent) => this.#onMenuClick(menu, event)}
        @pointerenter=${(event: PointerEvent) => this.#onMenuEnter(menu, event)}
        @pointerleave=${this.#onMenuLeave}
      ></jolly-button>
      <jolly-context-menu
        id="toolbar-menu"
        label="More actions"
        align="end"
        hover
        @jolly-context-action=${this.#onMenuAction}
      ></jolly-context-menu>
    `;
  }

  get #contextMenu(): ContextMenu {
    return this.renderRoot.querySelector<ContextMenu>("#toolbar-menu")!;
  }

  #fillMenu(
    menu: ToolbarMenu,
    trigger: HTMLElement
  ): ContextMenu {
    const anchor = trigger.getBoundingClientRect();
    this.#menuPoint = {
      x: anchor.right,
      y: anchor.bottom
    };
    this.#menuSession = MenuSession.from(
      menu.entries,
      (action) => this.#run(() => menu.run(action))
    );
    const contextMenu = this.#contextMenu;
    contextMenu.items = this.#menuSession.items;

    return contextMenu;
  }

  #onMenuClick(
    menu: ToolbarMenu,
    event: MouseEvent
  ): void {
    if (event.currentTarget instanceof HTMLElement) {
      this.#fillMenu(menu, event.currentTarget).openBelow(event.currentTarget);
    }
  }

  #onMenuEnter(
    menu: ToolbarMenu,
    event: PointerEvent
  ): void {
    if (this.busy || !(event.currentTarget instanceof HTMLElement)) {
      return;
    }

    const contextMenu = this.#contextMenu;
    if (!contextMenu.open) {
      this.#fillMenu(menu, event.currentTarget);
    }
    contextMenu.onTriggerPointerEnter(event);
  }

  readonly #onMenuLeave = (
    event: PointerEvent
  ): void => {
    this.#contextMenu.onTriggerPointerLeave(event);
  };

  readonly #onMenuAction = (
    event: CustomEvent<JollyContextActionDetail>
  ): void => {
    void this.#menuSession.run(event.detail.id, this.#menuPoint);
  };

  readonly #onSave = (): void => {
    const tags = this.sources?.tags;
    if (tags) {
      void this.#run(() => tags.create());
    }
  };

  readonly #onTargetChange = (
    event: Event
  ): void => {
    const detail = readDetail<JollyChangeDetail<string>>(event);
    const targets = this.sources?.targets;
    if (detail !== null && targets) {
      void this.#run(() => targets.open(detail.value));
    }
  };

  readonly #onVersionChange = (
    event: Event
  ): void => {
    const detail = readDetail<JollyChangeDetail<string | null>>(event);
    const tags = this.sources?.tags;
    if (detail !== null && tags) {
      void this.#run(() => tags.view(detail.value));
    }
  };

  async #restore(
    tags: EditorTags,
    name: string
  ): Promise<void> {
    const report = await tags.restore(name);
    if (report !== null && report.missing.length > 0) {
      const missing = report.missing
        .map((reference) => reference.id)
        .join(", ");
      this.error = `Restored, but these assets are missing: ${missing}`;
    }
  }

  async #run(
    task: () => Promise<unknown>
  ): Promise<void> {
    this.busy = true;
    this.error = null;
    try {
      await task();
    }
    catch (error) {
      this.error = errorMessage(error);
    }
    finally {
      this.busy = false;
    }
  }

  #repaintOn(
    source: ChangeSource | null
  ): Iterable<() => void> {
    if (source === null) {
      return [];
    }

    const repaint = (): void => {
      this.requestUpdate();
    };
    source.on("change", repaint);

    return [
      () => source.off("change", repaint)
    ];
  }
}

customElements.define("jolly-editor-toolbar", EditorToolbar);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-editor-toolbar": EditorToolbar;
  }
}
