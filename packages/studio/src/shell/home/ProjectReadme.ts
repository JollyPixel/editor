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
import { styleMap } from "lit/directives/style-map.js";
import type { AssetRecordData } from "@jolly-pixel/asset";
import type { CatalogClient } from "@jolly-pixel/asset-server/client";
import type { RoomSource } from "@jolly-pixel/editor.host";
import type { LiveMarkdown } from "@jolly-pixel/editor.script/markdown";
import { SubscriptionController } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/message";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { BrowserState } from "../../browser/BrowserState.ts";
import { recordAt } from "../../catalog/recordAt.ts";
import { cardRailStyles } from "../cardRailStyles.ts";
import { cardStyles } from "../cardStyles.ts";
import { StudioErrorEvent } from "../StudioErrorEvent.ts";
import {
  TextZoomController,
  textZoomStyles
} from "../TextZoomController.ts";
import type { AssetBrowserOptions } from "../assets/AssetBrowser.ts";
import { assetOpenEvent } from "../assets/assetOpen.ts";

export interface ProjectReadmeOptions extends Pick<AssetBrowserOptions, "catalog" | "kinds"> {
  rooms: RoomSource;
}

// CONSTANTS
const kReadmePath = "README.md";
const kEditLabel = `Edit ${kReadmePath}`;
const kDoneLabel = "Done editing";
const kOpenLabel = `Open ${kReadmePath} in the script editor`;
const kDecoder = new TextDecoder();
const kStarter = "# Project\n\nPresent the project to the people who join it.\n";
const kAbsoluteUrl = /^[a-z][a-z\d+.-]*:/i;

type ReadmeView =
  | { readonly state: "pending"; }
  | { readonly state: "missing"; }
  | { readonly state: "loading"; readonly record: AssetRecordData; }
  | { readonly state: "failed"; readonly record: AssetRecordData; readonly reason: string; }
  | { readonly state: "ready"; readonly record: AssetRecordData; readonly markdown: string; };

@customElement("project-readme")
export class ProjectReadme extends LitElement {
  static override styles = [
    cardStyles,
    cardRailStyles,
    textZoomStyles,
    css`
      :host {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
      }

      .card {
        flex: 1 1 auto;
      }

      jolly-markdown {
        --jolly-markdown-background: var(--studio-card);
      }

      jolly-button + .text-zoom {
        margin-top: var(--jolly-space-3);
      }

      .rail-page:has(> jolly-markdown[editable]) {
        padding-top: 0;
      }

      .empty {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--jolly-space-3);
        margin: 0;
        color: var(--jolly-text-muted);
      }
    `
  ];

  @property({ attribute: false })
  declare options: ProjectReadmeOptions | null;

  @property({ attribute: false })
  declare browserState: BrowserState;

  @state()
  declare _view: ReadmeView;

  @state()
  declare _creating: boolean;

  @state()
  declare _live: LiveMarkdown | null;

  @query(".card-body")
  declare _body: HTMLElement | null;

  @query("jolly-markdown")
  declare _markdown: HTMLElementTagNameMap["jolly-markdown"] | null;

  #catalog = new SubscriptionController<CatalogClient>(this, (catalog) => {
    catalog.on("change", this.#refresh);
    this.#refresh();

    return [
      () => catalog.off("change", this.#refresh)
    ];
  });

  #zoom = new TextZoomController(this, {
    load: () => this.browserState.readmeZoom,
    save: (zoom) => {
      this.browserState.readmeZoom = zoom;
    },
    scroller: () => this._body
  });

  #shown: string | null = null;

  constructor() {
    super();
    this.options = null;
    this.browserState = new BrowserState();
    this._view = { state: "pending" };
    this._creating = false;
    this._live = null;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    void this.#stopEditing();
  }

  protected override willUpdate(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("options") && this.options !== null) {
      void this.#stopEditing();
      this.#catalog.attach(this.options.catalog);
    }
  }

  override render(): TemplateResult {
    const view = this._view;

    return html`
      <section class="card" aria-label=${kReadmePath}>
        <div class="card-body railed" style=${styleMap(this.#zoom.style)}>
          <div class="rail">
            ${this.#railButtons(view)}
            ${view.state === "ready" ? this.#zoom.render() : nothing}
          </div>
          <div class="rail-page">
            ${this.#body(view)}
          </div>
          <div class="rail">
            <slot name="links"></slot>
          </div>
        </div>
      </section>
    `;
  }

  #body(
    view: ReadmeView
  ): TemplateResult | typeof nothing {
    switch (view.state) {
      case "missing":
        return this.#missing();
      case "pending":
      case "loading":
        return nothing;
      case "failed":
        return html`<jolly-message flush>Could not read ${kReadmePath}: ${view.reason}</jolly-message>`;
      case "ready":
        return html`
          <jolly-markdown
            .markdown=${view.markdown}
            @click=${this.#followLink}
          ></jolly-markdown>
        `;
    }
  }

  #missing(): TemplateResult {
    const kind = this.options?.kinds.resolve(kReadmePath);
    const creatable = kind !== undefined && this.options?.kinds.canEdit(kind.kind) === true;

    return html`
      <div class="empty">
        <p>Add a ${kReadmePath} at the project root to present the project here.</p>
        ${creatable ?
          html`
            <jolly-button
              icon="plus"
              ?disabled=${this._creating}
              @click=${this.#create}
            >Create ${kReadmePath}</jolly-button>
          ` :
          nothing}
      </div>
    `;
  }

  #railButtons(
    view: ReadmeView
  ): TemplateResult | typeof nothing {
    if (view.state === "pending" || view.state === "missing" || !this.#editable(view.record)) {
      return nothing;
    }

    const { record } = view;
    const editing = this._live !== null;
    const label = editing ? kDoneLabel : kEditLabel;

    return html`
      ${view.state === "ready" ?
        html`
          <jolly-button
            icon=${editing ? "check" : "pencil"}
            icon-only
            ?pressed=${editing}
            label=${label}
            title=${label}
            @click=${() => (editing ? this.#stopEditing() : this.#startEditing(record))}
          ></jolly-button>
        ` :
        nothing}
      <jolly-button
        icon="pop-out"
        icon-only
        label=${kOpenLabel}
        title=${kOpenLabel}
        @click=${async() => {
          await this.#stopEditing();
          this.dispatchEvent(assetOpenEvent(record.id));
        }}
      ></jolly-button>
    `;
  }

  #editable(
    record: AssetRecordData
  ): boolean {
    return this.options?.kinds.canEdit(record.kind) ?? false;
  }

  async #startEditing(
    record: AssetRecordData
  ): Promise<void> {
    const view = this._markdown;
    if (this.options === null || view === null || this._live !== null) {
      return;
    }

    const { LiveMarkdown } = await import("@jolly-pixel/editor.script/markdown");
    const live = LiveMarkdown.open({
      rooms: this.options.rooms,
      asset: record,
      view
    });
    this._live = live;
    try {
      await live.ready;
    }
    catch (error) {
      await this.#stopEditing();
      this.dispatchEvent(
        StudioErrorEvent.from(error, `Could not edit ${kReadmePath}`)
      );
    }
  }

  async #stopEditing(): Promise<void> {
    const live = this._live;
    if (live === null) {
      return;
    }

    this._live = null;
    await live.close();
    this.#shown = null;
    this.#refresh();
  }

  readonly #refresh = (): void => {
    const catalog = this.#catalog.current;
    const record = catalog === null ? null : recordAt(catalog.records(), kReadmePath);
    if (catalog === null || record === null) {
      void this.#stopEditing();
      this.#shown = null;
      this._view = { state: "missing" };

      return;
    }

    const version = `${record.id}@${record.revision ?? ""}`;
    if (version === this.#shown || this._live !== null) {
      return;
    }
    this.#shown = version;
    if (this._view.state === "pending" || this._view.state === "missing") {
      this._view = { state: "loading", record };
    }
    void this.#load(catalog, record, version);
  };

  async #load(
    catalog: CatalogClient,
    record: AssetRecordData,
    version: string
  ): Promise<void> {
    let view: ReadmeView;
    try {
      const [content] = await Promise.all([
        catalog.read(record.id),
        import("@jolly-pixel/editor.script/markdown")
      ]);
      view = {
        state: "ready",
        record,
        markdown: kDecoder.decode(content)
      };
    }
    catch (error) {
      view = {
        state: "failed",
        record,
        reason: errorMessage(error)
      };
    }

    if (catalog === this.#catalog.current && version === this.#shown) {
      this._view = view;
    }
  }

  readonly #create = async(): Promise<void> => {
    const catalog = this.#catalog.current;
    if (catalog === null || this._creating) {
      return;
    }

    this._creating = true;
    try {
      const assetId = await catalog.create(
        kReadmePath,
        new TextEncoder().encode(kStarter),
        { onConflict: "suffix" }
      );
      this.dispatchEvent(assetOpenEvent(assetId));
    }
    catch (error) {
      this.dispatchEvent(
        StudioErrorEvent.from(error, `Could not create ${kReadmePath}`)
      );
    }
    finally {
      this._creating = false;
    }
  };

  readonly #followLink = (
    event: MouseEvent
  ): void => {
    if (event.defaultPrevented) {
      return;
    }

    const link = event.composedPath()
      .find((target) => target instanceof HTMLAnchorElement);
    const href = link?.getAttribute("href") ?? null;
    if (href === null || kAbsoluteUrl.test(href)) {
      return;
    }

    event.preventDefault();
    const path = projectPath(href);
    const catalog = this.#catalog.current;
    const target = path === null || catalog === null ?
      null :
      recordAt(catalog.records(), path);
    if (target !== null) {
      this.dispatchEvent(assetOpenEvent(target.id));
    }
  };
}

function projectPath(
  href: string
): string | null {
  const [path] = href.split(/[?#]/);
  try {
    return path === "" ? null : decodeURI(path).replace(/^\.?\//, "");
  }
  catch {
    return null;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "project-readme": ProjectReadme;
  }
}
