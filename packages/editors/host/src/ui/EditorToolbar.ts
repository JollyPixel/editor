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
  ContextMenuController,
  MenuSession,
  SubscriptionController,
  menuPointBelow,
  readDetail,
  type ContextMenu,
  type JollyChangeDetail,
  type JollyOption,
  type MenuEntry,
  type MenuItem
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/select";
import { AssetPath } from "@jolly-pixel/asset";
import type { AssetTag } from "@jolly-pixel/asset-server/client";
import type { Lantern } from "@jolly-pixel/lantern";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { ConnectionStatus } from "../connection/ConnectionStatus.ts";
import type { EditorTags } from "../session/EditorTags.ts";
import type {
  EditorToolbarShell,
  EditorToolbarSources
} from "../session/EditorToolbarSources.ts";
import { windowShortcutLabel } from "../shell/windowShortcut.ts";
import { windowToggle } from "../shell/windowToggle.ts";
import { AssetMenu } from "./AssetMenu.ts";
import "./toolbarIcons.ts";

// CONSTANTS
const kCurrentVersion = "";
const kWelcomeAction = "lantern:welcome";
const kDateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "short",
  timeStyle: "short"
});

interface AssetGroup {
  options: JollyOption<string>[];
  current: string;
  menu: AssetMenu;
}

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

    .bar {
      display: flex;
      box-sizing: border-box;
      align-items: center;
      gap: var(--jolly-space-3, 12px);
      min-height: calc(
        var(--jolly-row-height, 20px) + (2 * var(--jolly-space-1, 4px))
      );
      padding: 0 var(--jolly-space-2, 8px) 0 0;
      overflow: clip;

      --jolly-field-inset-start: 0px;
    }

    .bar:has(> .group:last-child) {
      padding-inline-end: 0;
    }

    .group {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
    }

    .asset {
      flex: 1 1 0;
      max-width: 260px;
    }

    .version {
      flex: 3 1 0;
    }

    .group > jolly-select {
      flex: 1 1 0;
      width: 0;
      min-width: 100px;
    }

    .version > jolly-select {
      min-width: 160px;
    }

    .caption {
      flex: none;
      color: var(--jolly-text-muted, #9aa1ab);
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .save-version {
      flex: none;
    }

    #save-version-compact {
      display: none;
    }

    .group > jolly-button[icon-only] {
      --jolly-icon-button-size: var(--jolly-row-height, 20px);

      flex: none;
    }

    .read-only {
      --jolly-icon-size: 12px;

      display: inline-flex;
      flex: none;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
      margin-inline-end: var(--jolly-space-2, 8px);
      color: var(--jolly-warning, #e0a43a);
      font-weight: 600;
      white-space: nowrap;
    }

    .status {
      display: flex;
      flex: none;
      gap: inherit;
      margin-inline-start: auto;
    }

    .view-only,
    .offline {
      --jolly-icon-size: 12px;

      display: inline-flex;
      flex: none;
      align-items: center;
      gap: var(--jolly-space-1, 4px);
      font-weight: 600;
      white-space: nowrap;
    }

    .view-only {
      color: var(--jolly-text-muted, #9aa3b2);
    }

    .offline {
      color: var(--jolly-warning, #e0a43a);
    }

    .tours,
    .window {
      --jolly-icon-button-size: var(--jolly-row-height, 20px);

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
      .bar {
        gap: var(--jolly-space-2, 8px);
        padding-inline-end: var(--jolly-space-1, 4px);
      }

      .caption,
      #save-version {
        display: none;
      }

      #save-version-compact {
        display: inline-flex;
      }

      .group > jolly-select,
      .version > jolly-select {
        min-width: 64px;
      }
    }

    @container (width < 360px) {
      .read-only {
        gap: 0;
        margin-inline-end: 0;
      }

      .read-only .label,
      .view-only .label,
      .offline .label {
        display: none;
      }

      .group > jolly-select,
      .version > jolly-select {
        min-width: 48px;
      }
    }
  `;

  declare protected busy: boolean;
  declare protected error: string | null;

  #assets: AssetGroup | null = null;
  #assetsStale = true;
  #tours: Lantern | null = null;
  #toursMenu = new ContextMenuController(
    () => this.renderRoot.querySelector<ContextMenu>("#tours-menu")!,
    () => MenuSession.EMPTY
  );
  #assetMenu = new ContextMenuController(
    () => this.renderRoot.querySelector<ContextMenu>("#asset-menu")!,
    () => MenuSession.EMPTY
  );
  #offline: ConnectionStatus | null = null;
  #viewOnly = false;

  #sources = new SubscriptionController<EditorToolbarSources | null>(
    this,
    (sources) => {
      this.#assetsStale = true;
      void sources?.tags?.load().catch((error: unknown) => {
        this.error = errorMessage(error);
      });

      return [
        ...this.#repaintOn(sources?.targets ?? null, () => {
          this.#assetsStale = true;
        }),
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
    this.#assetsStale = true;
    this.#sources.attach(sources);
  }

  protected override willUpdate(): void {
    const {
      tags = null,
      connectionStatus = null,
      access = null,
      lantern = null,
      shell = null
    } = this.sources ?? {};
    this.#viewOnly = access?.viewOnly ?? false;
    if (this.#assetsStale) {
      this.#assetsStale = false;
      this.#assets = this.sources === null ? null : assetGroup(this.sources);
    }
    this.#tours = lantern !== null && lantern.size > 0 ? lantern : null;
    this.#offline = connectionStatus?.online === false ?
      connectionStatus :
      null;
    this.toggleAttribute(
      "empty",
      this.#assets === null &&
      tags === null &&
      this.#tours === null &&
      !this.#viewOnly &&
      this.#offline === null &&
      shell === null
    );
  }

  override render(): TemplateResult {
    const { tags = null, shell = null } = this.sources ?? {};

    return html`
      <div class="bar">
        ${this.#tours === null ? nothing : this.#renderTours(this.#tours)}
        ${this.#assets === null ? nothing : this.#renderTargets(this.#assets)}
        ${tags === null ? nothing : this.#renderVersions(tags)}
        ${this.#renderStatus(shell)}
        ${this.error === null ?
          nothing :
          html`<span class="error" role="alert" title=${this.error}>${this.error}</span>`}
      </div>
    `;
  }

  #renderTours(
    lantern: Lantern
  ): TemplateResult {
    return html`
      <jolly-button
        id="tours"
        class="tours"
        data-tour="tours"
        icon="help"
        icon-only
        label="Tours"
        title="Tours"
        @click=${(event: MouseEvent) => this.#onTours(lantern, event)}
      ></jolly-button>
      <jolly-context-menu
        id="tours-menu"
        label="Tours"
        @jolly-context-action=${this.#toursMenu.onContextAction}
      ></jolly-context-menu>
    `;
  }

  #onTours(
    lantern: Lantern,
    event: MouseEvent
  ): void {
    const tours = [...lantern];
    if (tours.length === 1 && lantern.greeting === null) {
      lantern.start(tours[0]);

      return;
    }

    const items = tours.map((tour): MenuEntry<string> => {
      const item: MenuItem<string> = {
        id: tour.id,
        label: tour.title
      };

      return lantern.seen.has(tour) ? { ...item, icon: "check" } : item;
    });
    if (lantern.greeting !== null) {
      items.unshift({
        id: kWelcomeAction,
        label: "Welcome…"
      }, "separator");
    }
    this.#toursMenu.open(
      MenuSession.from(items, (id) => {
        if (id === kWelcomeAction) {
          void lantern.showWelcome();
        }
        else {
          lantern.start(lantern.tour(id));
        }
      }),
      menuPointBelow(event)
    );
  }

  #renderTargets(
    assets: AssetGroup
  ): TemplateResult {
    return html`
      <div class="group asset">
        <span class="caption" id="asset-caption">Asset</span>
        <jolly-select
          aria-labelledby="asset-caption"
          .options=${assets.options}
          .value=${assets.current}
          ?disabled=${this.busy}
          @jolly-change=${this.#onTargetChange}
        ></jolly-select>
        <jolly-button
          id="asset-actions"
          icon="asset-actions"
          icon-only
          label="Asset actions"
          title="Asset actions"
          ?disabled=${this.busy}
          @click=${(event: MouseEvent) => this.#onAssetActions(assets.menu, event)}
        ></jolly-button>
        <jolly-context-menu
          id="asset-menu"
          label="Asset actions"
          @jolly-context-action=${this.#assetMenu.onContextAction}
        ></jolly-context-menu>
      </div>
    `;
  }

  #renderVersions(
    tags: EditorTags
  ): TemplateResult {
    const { viewing } = tags;

    return html`
      <div class="group version">
        <span class="caption" id="version-caption">Version</span>
        <jolly-select
          aria-labelledby="version-caption"
          .options=${versionOptions(tags)}
          .value=${viewing ?? kCurrentVersion}
          ?disabled=${this.busy}
          @jolly-change=${this.#onVersionChange}
        ></jolly-select>
        ${viewing === null ?
          html`
            <jolly-button
              id="save-version"
              class="save-version"
              icon="version-save"
              variant="accent"
              ?disabled=${this.busy || !tags.canTag}
              @click=${this.#onCreate}
            >Save version</jolly-button>
            <jolly-button
              id="save-version-compact"
              class="save-version"
              icon="version-save"
              icon-only
              variant="accent"
              label="Save version"
              title="Save version"
              ?disabled=${this.busy || !tags.canTag}
              @click=${this.#onCreate}
            ></jolly-button>
          ` :
          html`
            <span
              class="read-only"
              title="A saved version cannot be edited"
            ><jolly-icon name="lock"></jolly-icon><span class="label">Read-only</span></span>
            <jolly-button
              id="restore-version"
              icon="revert"
              icon-only
              variant="accent"
              label="Restore this version"
              title="Restore this version"
              ?disabled=${this.busy || !tags.canRestore}
              @click=${() => void this.#run(() => this.#restore(tags, viewing))}
            ></jolly-button>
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
          `}
      </div>
    `;
  }

  #renderStatus(
    shell: EditorToolbarShell | null
  ): TemplateResult | typeof nothing {
    if (!this.#viewOnly && this.#offline === null && shell === null) {
      return nothing;
    }

    return html`
      <span class="status">
        ${this.#viewOnly ? this.#renderViewOnly() : nothing}
        ${this.#offline === null ? nothing : this.#renderOffline(this.#offline)}
        ${shell === null ? nothing : this.#renderWindow(shell)}
      </span>
    `;
  }

  #renderWindow(
    shell: EditorToolbarShell
  ): TemplateResult {
    const { icon, label } = windowToggle(!shell.framed);

    return html`
      <jolly-button
        class="window"
        icon=${icon}
        icon-only
        label=${label}
        title=${`${label} (${windowShortcutLabel()})`}
        @click=${() => shell.toggleWindow()}
      ></jolly-button>
    `;
  }

  #renderViewOnly(): TemplateResult {
    return html`
      <span
        class="view-only"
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
        class="offline"
        role="status"
        title=${title}
      ><jolly-icon name="offline"></jolly-icon><span class="label">Offline</span></span>
    `;
  }

  readonly #onCreate = (): void => {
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

  #onAssetActions(
    menu: AssetMenu,
    event: MouseEvent
  ): void {
    this.#assetMenu.open(
      MenuSession.from(menu.entries, (action) => this.#run(() => menu.run(action))),
      menuPointBelow(event)
    );
  }

  readonly #onVersionChange = (
    event: Event
  ): void => {
    const detail = readDetail<JollyChangeDetail<string>>(event);
    const tags = this.sources?.tags;
    if (detail !== null && tags) {
      void this.#run(() => tags.view(
        detail.value === kCurrentVersion ? null : detail.value
      ));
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
    source: ChangeSource | null,
    beforeRepaint?: () => void
  ): Iterable<() => void> {
    if (source === null) {
      return [];
    }

    const repaint = (): void => {
      beforeRepaint?.();
      this.requestUpdate();
    };
    source.on("change", repaint);

    return [
      () => source.off("change", repaint)
    ];
  }
}

function assetGroup(
  sources: EditorToolbarSources
): AssetGroup | null {
  const { targets, archives } = sources;
  if (targets === null) {
    return null;
  }

  const options = Array.from(targets, (record) => {
    return {
      value: record.id,
      label: new AssetPath(record.path).withoutExtension().toString()
    };
  });

  return {
    options,
    current: targets.current,
    menu: new AssetMenu(targets, archives)
  };
}

function versionOptions(
  tags: EditorTags
): JollyOption<string>[] {
  const options: JollyOption<string>[] = [
    {
      value: kCurrentVersion,
      label: "Current version"
    }
  ];
  for (const tag of tags) {
    options.push({
      value: tag.name,
      label: [tag.name, formatCreatedAt(tag), tag.message]
        .filter(Boolean)
        .join(" · ")
    });
  }
  for (const tag of tags.restorePoints()) {
    options.push({
      value: tag.name,
      label: `Before restore · ${formatCreatedAt(tag)}`
    });
  }

  return options;
}

function formatCreatedAt(
  tag: AssetTag
): string {
  return kDateFormat.format(new Date(tag.createdAt));
}

customElements.define("jolly-editor-toolbar", EditorToolbar);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-editor-toolbar": EditorToolbar;
  }
}
