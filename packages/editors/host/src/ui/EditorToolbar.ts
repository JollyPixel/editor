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
  type IconName,
  type JollyChangeDetail,
  type MenuPoint
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { EditorTags } from "../session/EditorTags.ts";
import type { EditorToolbarSources } from "./EditorToolbarSources.ts";
import { assetChoices } from "./assetChoices.ts";
import { EDITOR_TOOLBAR_VIEW_STYLES } from "./toolbarViewStyles.ts";
import { ToolbarMenu } from "./ToolbarMenu.ts";
import { profilerShortcutLabel } from "../runtime/profilerShortcut.ts";
import { versionEntries } from "./versionEntries.ts";
import "./AssetSwitcher.ts";
import "./VersionBanner.ts";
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

interface StatusChip {
  readonly kind: "view-only" | "offline";
  readonly icon: IconName;
  readonly label: string;
  readonly title: string;
}

// CONSTANTS
const kMenuPoint: MenuPoint = Object.freeze({
  x: 0,
  y: 0
});
const kViewOnlyChip: StatusChip = Object.freeze({
  kind: "view-only",
  icon: "view-only",
  label: "View only",
  title: "Your role can only view this asset"
});
const kReconnectingChip: StatusChip = Object.freeze({
  kind: "offline",
  icon: "offline",
  label: "Offline",
  title: "Reconnecting to the server"
});
const kUnsavedOfflineChip: StatusChip = Object.freeze({
  ...kReconnectingChip,
  title: "Your changes are kept in this browser and sent once the server is back"
});

export class EditorToolbar extends LitElement {
  static override properties: PropertyDeclarations = {
    busy: { state: true },
    error: { state: true }
  };

  static override styles = [
    EDITOR_TOOLBAR_VIEW_STYLES,
    css`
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

      .bar > .separator {
        margin-inline: 0;
      }

      .view {
        --jolly-control-height: var(--jolly-editor-toolbar-control-height);
        --jolly-icon-button-size: var(--jolly-editor-toolbar-control-height);

        display: flex;
        flex: 0 1 auto;
        align-items: center;
        min-width: 0;
      }

      .view[hidden] {
        display: none;
      }

      ::slotted([slot="view"]) {
        min-width: 0;
      }

      .fill {
        display: flex;
        flex: 1 1 0;
        justify-content: flex-end;
        min-width: 0;
      }

      .error {
        overflow: hidden;
        min-width: 0;
        color: var(--jolly-danger, #e5484d);
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .chip {
        --jolly-icon-size: 12px;

        display: inline-flex;
        box-sizing: border-box;
        flex: none;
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

      #more-actions,
      #profiler-toggle {
        --jolly-control-height: var(--jolly-editor-toolbar-control-height);
        --jolly-icon-button-size: var(--jolly-editor-toolbar-control-height);

        flex: none;
      }

      #profiler-toggle {
        position: relative;
      }

      #profiler-toggle[data-recording]::after {
        position: absolute;
        inset-block-start: 3px;
        inset-inline-end: 3px;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--jolly-tone-coral-fill, #e5484d);
        content: "";
        pointer-events: none;
      }

      @container (width < 360px) {
        .chip .label {
          display: none;
        }

        .chip {
          padding: 0 var(--jolly-space-1, 4px);
        }
      }
    `
  ];

  declare protected busy: boolean;
  declare protected error: string | null;

  readonly #contextMenu = this.#createContextMenu();
  #menu: ToolbarMenu | null = null;
  #menuSession = MenuSession.EMPTY;
  #chips: StatusChip[] = [];
  #hasView = false;

  #sources = new SubscriptionController<EditorToolbarSources | null>(
    this,
    (sources) => {
      if (sources === null) {
        return [];
      }

      void sources.tags?.load().catch((error: unknown) => {
        this.error = errorMessage(error);
      });

      const repaint = (): void => {
        this.requestUpdate();
      };
      const changing: (ChangeSource | null)[] = [
        sources.targets,
        sources.tags,
        sources.connectionStatus,
        sources.access,
        sources.lantern,
        sources.profiler
      ];

      return changing
        .filter((source) => source !== null)
        .map((source) => {
          source.on("change", repaint);

          return () => source.off("change", repaint);
        });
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
    this.#menu = sources === null ? null : ToolbarMenu.from(sources);
    this.#chips = statusChips(sources);
    this.#hasView = [...this.children].some((child) => child.slot === "view");
    this.toggleAttribute("viewing", (sources?.tags?.viewing ?? null) !== null);
    this.toggleAttribute(
      "empty",
      !this.#hasLead() &&
      !this.#hasView &&
      this.#chips.length === 0 &&
      (this.sources?.profiler?.state ?? "detached") === "detached" &&
      this.#menu === null
    );
  }

  override render(): TemplateResult {
    return html`
      <div class="bar">
        ${this.#renderLead()}
        ${this.#hasLead() && this.#hasView ?
          html`<span class="separator" role="separator" aria-orientation="vertical"></span>` :
          nothing}
        <span class="view" ?hidden=${!this.#hasView}><slot
          name="view"
          @slotchange=${this.#onViewChange}
        ></slot></span>
        <span class="fill">${this.error === null ?
          nothing :
          html`<span class="error" role="alert" title=${this.error}>${this.error}</span>`}</span>
        ${this.#chips.map(renderChip)}
        ${this.#renderProfilerToggle()}
        ${this.#menu === null ? nothing : this.#renderMenu()}
      </div>
    `;
  }

  #hasLead(): boolean {
    const { targets = null, tags = null } = this.sources ?? {};

    return targets !== null || tags !== null;
  }

  #renderLead(): TemplateResult | typeof nothing {
    const { targets = null, tags = null } = this.sources ?? {};
    const viewing = tags?.viewing ?? null;
    if (tags !== null && viewing !== null) {
      return this.#renderBanner(tags, viewing);
    }

    return html`
      ${targets === null ? nothing : html`
        <jolly-editor-asset-switcher
          .choices=${assetChoices(targets)}
          .current=${targets.current}
          ?disabled=${this.busy}
          @jolly-change=${this.#onTargetChange}
        ></jolly-editor-asset-switcher>
      `}
      ${tags === null ? nothing : html`
        <jolly-editor-version-history
          .entries=${versionEntries(tags)}
          .viewing=${tags.viewing}
          ?can-save=${tags.canTag}
          ?disabled=${this.busy}
          @jolly-change=${this.#onVersionChange}
          @jolly-save=${() => void this.#run(() => tags.create())}
        ></jolly-editor-version-history>
      `}
    `;
  }

  #renderBanner(
    tags: EditorTags,
    viewing: string
  ): TemplateResult {
    const entry = versionEntries(tags).find((candidate) => candidate.name === viewing);

    return html`
      <jolly-editor-version-banner
        .label=${entry?.label ?? viewing}
        .detail=${entry?.detail ?? ""}
        ?can-restore=${tags.canRestore}
        ?can-delete=${tags.canUntag}
        ?disabled=${this.busy}
        @jolly-change=${this.#onVersionChange}
        @jolly-restore=${() => void this.#run(() => this.#restore(tags, viewing))}
        @jolly-delete=${() => void this.#run(() => tags.delete(viewing))}
      ></jolly-editor-version-banner>
    `;
  }

  #renderProfilerToggle(): TemplateResult | typeof nothing {
    const profiler = this.sources?.profiler ?? null;
    if (profiler === null || profiler.state === "detached") {
      return nothing;
    }

    const status = profiler.recording ? "Profiler, recording" : "Profiler";

    return html`
      <jolly-button
        id="profiler-toggle"
        icon="profiler"
        icon-only
        label="Profiler"
        title=${profiler.blockedBy ?? `${status} (${profilerShortcutLabel()})`}
        ?data-recording=${profiler.recording}
        .pressed=${profiler.state === "shown"}
        ?disabled=${profiler.state === "blocked"}
        @click=${() => profiler.toggle()}
      ></jolly-button>
    `;
  }

  #renderMenu(): TemplateResult {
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
        @click=${this.#onMenuClick}
        @pointerenter=${this.#onMenuEnter}
        @pointerleave=${this.#contextMenu.onTriggerPointerLeave}
      ></jolly-button>
      ${this.#contextMenu}
    `;
  }

  #createContextMenu(): ContextMenu {
    const menu = document.createElement("jolly-context-menu");
    menu.id = "toolbar-menu";
    menu.label = "More actions";
    menu.align = "end";
    menu.hover = true;
    menu.addEventListener("jolly-context-action", (event) => {
      void this.#menuSession.run(event.detail.id, kMenuPoint);
    });

    return menu;
  }

  #refillMenu(): void {
    const menu = this.#menu;
    this.#menuSession = menu === null ?
      MenuSession.EMPTY :
      MenuSession.from(menu.entries, (action) => this.#run(() => menu.run(action)));
    this.#contextMenu.items = this.#menuSession.items;
  }

  readonly #onMenuClick = (
    event: MouseEvent
  ): void => {
    this.#refillMenu();
    this.#contextMenu.onTriggerClick(event);
  };

  readonly #onMenuEnter = (
    event: PointerEvent
  ): void => {
    if (!this.#contextMenu.open) {
      this.#refillMenu();
    }
    this.#contextMenu.onTriggerPointerEnter(event);
  };

  readonly #onViewChange = (): void => {
    this.requestUpdate();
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
}

function statusChips(
  sources: EditorToolbarSources | null
): StatusChip[] {
  const chips: StatusChip[] = [];
  if (sources?.access?.viewOnly) {
    chips.push(kViewOnlyChip);
  }

  const connection = sources?.connectionStatus ?? null;
  if (connection !== null && !connection.online) {
    chips.push(connection.unsaved ? kUnsavedOfflineChip : kReconnectingChip);
  }

  return chips;
}

function renderChip(
  chip: StatusChip
): TemplateResult {
  return html`
    <span
      class="chip ${chip.kind}"
      role="status"
      title=${chip.title}
    ><jolly-icon name=${chip.icon}></jolly-icon><span class="label">${chip.label}</span></span>
  `;
}

customElements.define("jolly-editor-toolbar", EditorToolbar);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-editor-toolbar": EditorToolbar;
  }
}
