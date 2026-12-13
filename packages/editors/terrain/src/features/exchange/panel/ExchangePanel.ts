// Import Third-party Dependencies
import {
  css,
  html,
  LitElement,
  nothing,
  type PropertyValues,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  state
} from "lit/decorators.js";
import type { TerrainDocument } from "@jolly-pixel/asset.terrain/client";
import {
  CHUNK_TIERS,
  HEIGHT_RANGE,
  InvalidImageError,
  type ChunkRect,
  type ChunkTier,
  type HeightRange
} from "@jolly-pixel/terrain.renderer";
import {
  readDetail,
  type JollyChangeDetail
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/number";
import "@jolly-pixel/ui/elements/select";
import { pickFiles } from "@jolly-pixel/utils/dom";

// Import Internal Dependencies
import {
  canImportHeights,
  TERRAIN_CAPABILITY_TABLE,
  type TerrainAccess
} from "../../../access/TerrainAccess.ts";
import type {
  ChosenHeightmap,
  ChosenMask,
  ExchangeFile,
  HeightmapFormat,
  TerrainExchange
} from "../model/TerrainExchange.ts";
import "./exchangeIcons.ts";

// CONSTANTS
const kHeightmapAccept = ".png,.raw,.r16,.json";
const kMaskAccept = ".png";

export interface ExchangePanelContext {
  document: Pick<TerrainDocument, "materials">;
  exchange: TerrainExchange;
  download(file: ExchangeFile): void;
}

@customElement("terrain-exchange-panel")
export class ExchangePanel extends LitElement {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-3, 12px);
      padding: var(--jolly-space-2, 8px);
      min-height: 100%;
      box-sizing: border-box;
      color: var(--jolly-text);
    }

    section {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-2, 8px);
    }

    h3 {
      margin: 0;
      font-size: inherit;
    }

    .row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--jolly-space-2, 8px);
    }

    .status {
      margin: 0;
      color: var(--jolly-text-muted);
    }

    .status[data-failed] {
      color: var(--jolly-danger, #f26d6d);
    }

  `;

  @property({ attribute: false })
  declare context: ExchangePanelContext | null;

  @property({ attribute: false })
  declare access: TerrainAccess;

  @state()
  declare private rect: ChunkRect;

  @state()
  declare private tier: ChunkTier;

  @state()
  declare private format: HeightmapFormat;

  @state()
  declare private range: HeightRange;

  @state()
  declare private heightmap: ChosenHeightmap | null;

  @state()
  declare private masks: readonly ChosenMask[];

  @state()
  declare private busy: boolean;

  @state()
  declare private status: { readonly text: string; readonly failed: boolean; } | null;

  constructor() {
    super();
    this.context = null;
    this.access = TERRAIN_CAPABILITY_TABLE.full;
    this.rect = { x: 0, z: 0, columns: 1, rows: 1 };
    this.tier = 1;
    this.format = "png";
    this.range = { min: 0, max: 100 };
    this.heightmap = null;
    this.masks = [];
    this.busy = false;
    this.status = null;
  }

  protected override willUpdate(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("context") && this.context !== null) {
      this.rect = this.context.exchange.wholeRect();
    }
  }

  override render(): TemplateResult | typeof nothing {
    const context = this.context;
    if (context === null) {
      return nothing;
    }

    return html`
      ${this.#renderRect(context)}
      ${this.#renderHeightmap(context)}
      ${this.#renderSplat(context)}
      ${this.status === null ?
        nothing :
        html`<p class="status" role="status" ?data-failed=${this.status.failed}>${this.status.text}</p>`}
    `;
  }

  #renderRect(
    context: ExchangePanelContext
  ): TemplateResult {
    const { x, z, columns, rows } = this.rect;

    return html`
      <section>
        <h3>Chunks</h3>
        <div class="row">
          ${this.#rectField("West chunk", "x", x)}
          ${this.#rectField("South chunk", "z", z)}
          ${this.#rectField("Columns", "columns", columns, 1)}
          ${this.#rectField("Rows", "rows", rows, 1)}
        </div>
        <jolly-button
          label="Whole terrain"
          data-action="whole-terrain"
          @click=${() => {
            this.rect = context.exchange.wholeRect();
          }}
        ></jolly-button>
      </section>
    `;
  }

  #rectField(
    label: string,
    field: keyof ChunkRect,
    value: number,
    min?: number
  ): TemplateResult {
    return html`
      <jolly-number
        label=${label}
        data-field=${field}
        min=${min ?? nothing}
        .value=${value}
        @jolly-change=${(event: Event) => {
          const detail = readDetail<JollyChangeDetail<number>>(event);
          if (detail !== null) {
            this.rect = { ...this.rect, [field]: detail.value };
          }
        }}
      ></jolly-number>
    `;
  }

  #renderHeightmap(
    context: ExchangePanelContext
  ): TemplateResult {
    const { heightmap, range, busy } = this;

    return html`
      <section>
        <h3>Heightmap</h3>
        <div class="row">
          <jolly-select
            label="Detail"
            data-field="tier"
            .options=${CHUNK_TIERS.map((tier) => {
              return { value: tier, label: `×${tier}, ${1 / tier} m` };
            })}
            .value=${this.tier}
            @jolly-change=${(event: Event) => {
              const detail = readDetail<JollyChangeDetail<ChunkTier>>(event);
              if (detail !== null) {
                this.tier = detail.value;
              }
            }}
          ></jolly-select>
          <jolly-select
            label="Format"
            data-field="format"
            .options=${[{ value: "png", label: "16-bit PNG" }, { value: "raw", label: "RAW" }]}
            .value=${this.format}
            @jolly-change=${(event: Event) => {
              const detail = readDetail<JollyChangeDetail<HeightmapFormat>>(event);
              if (detail !== null) {
                this.format = detail.value;
              }
            }}
          ></jolly-select>
          ${this.#rangeField("Lowest height", "min", range.min)}
          ${this.#rangeField("Highest height", "max", range.max)}
        </div>
        <jolly-button
          label="Export heightmap"
          data-action="export-heightmap"
          ?disabled=${busy}
          @click=${() => this.#exportHeightmap(context)}
        ></jolly-button>
        <jolly-button
          label="Choose heightmap"
          data-action="choose-heightmap"
          ?disabled=${busy || !canImportHeights(this.access)}
          @click=${() => this.#chooseHeightmap(context)}
        ></jolly-button>
        ${heightmap === null ? nothing : this.#renderImport(context, heightmap)}
      </section>
    `;
  }

  #renderImport(
    context: ExchangePanelContext,
    heightmap: ChosenHeightmap
  ): TemplateResult {
    const { width, height, depth } = heightmap.image;

    return html`
      <p class="status">${width}×${height} px, ${depth}-bit</p>
      <jolly-button
        label="Import heightmap"
        data-action="import-heightmap"
        variant="accent"
        ?disabled=${this.busy || !canImportHeights(this.access)}
        @click=${() => this.#importHeightmap(context, heightmap)}
      ></jolly-button>
    `;
  }

  #rangeField(
    label: string,
    field: keyof HeightRange,
    value: number
  ): TemplateResult {
    return html`
      <jolly-number
        label=${label}
        data-field=${field}
        step="0.1"
        min=${HEIGHT_RANGE.min}
        max=${HEIGHT_RANGE.max}
        .value=${value}
        @jolly-change=${(event: Event) => {
          const detail = readDetail<JollyChangeDetail<number>>(event);
          if (detail !== null) {
            this.range = { ...this.range, [field]: detail.value };
          }
        }}
      ></jolly-number>
    `;
  }

  #renderSplat(
    context: ExchangePanelContext
  ): TemplateResult {
    const { masks, busy } = this;
    const materials = context.document.materials.materials().map(({ slot, name }) => {
      return { value: slot, label: name };
    });
    const unmatched = masks.some(({ slot }) => slot === null);

    return html`
      <section>
        <h3>Splat map</h3>
        <jolly-button
          label="Export splat map"
          data-action="export-splat"
          ?disabled=${busy}
          @click=${() => this.#exportSplat(context)}
        ></jolly-button>
        <jolly-button
          label="Choose masks"
          data-action="choose-masks"
          ?disabled=${busy || !this.access.has("paint")}
          @click=${() => this.#chooseMasks(context)}
        ></jolly-button>
        ${masks.map((mask, index) => html`
          <jolly-select
            label=${mask.name}
            data-mask=${mask.name}
            .options=${materials}
            .value=${mask.slot}
            @jolly-change=${(event: Event) => {
              const detail = readDetail<JollyChangeDetail<number>>(event);
              if (detail !== null) {
                this.masks = this.masks.with(index, { ...mask, slot: detail.value });
              }
            }}
          ></jolly-select>
        `)}
        ${masks.length === 0 ?
          nothing :
          html`
            <jolly-button
              label="Import splat map"
              data-action="import-splat"
              variant="accent"
              ?disabled=${busy || unmatched || !this.access.has("paint")}
              @click=${() => this.#importSplat(context)}
            ></jolly-button>
          `}
      </section>
    `;
  }

  #exportHeightmap = (
    { exchange, download }: ExchangePanelContext
  ): Promise<void> => this.#run(async() => {
    const files = await exchange.exportHeightmap(this.rect, this.tier, this.format);
    files.forEach(download);

    return `Saved ${files[0].name} and its sidecar.`;
  });

  #exportSplat = (
    { exchange, download }: ExchangePanelContext
  ): Promise<void> => this.#run(async() => {
    const files = await exchange.exportSplat(this.rect);
    files.forEach(download);

    return files.length === 1 ? "Saved 1 mask." : `Saved ${files.length} masks.`;
  });

  #chooseHeightmap = async(
    context: ExchangePanelContext
  ): Promise<void> => {
    const files = await pickFiles({
      accept: kHeightmapAccept,
      multiple: true
    });
    if (files.length > 0) {
      await this.#onHeightmapChosen(context, files);
    }
  };

  #chooseMasks = async(
    context: ExchangePanelContext
  ): Promise<void> => {
    const files = await pickFiles({
      accept: kMaskAccept,
      multiple: true
    });
    if (files.length > 0) {
      await this.#onMasksChosen(context, files);
    }
  };

  #onHeightmapChosen = (
    context: ExchangePanelContext,
    files: File[]
  ): Promise<void> => this.#run(async() => {
    const chosen = await context.exchange.chooseHeightmap(await readFiles(files));
    this.heightmap = chosen;
    if (chosen.sidecar !== null) {
      const { min, max, tier, rect } = chosen.sidecar;
      this.range = { min, max };
      this.tier = tier;
      this.rect = rect;
    }

    return "Check the rectangle and the heights, then import.";
  });

  #onMasksChosen = (
    context: ExchangePanelContext,
    files: File[]
  ): Promise<void> => this.#run(async() => {
    this.masks = await context.exchange.chooseMasks(await readFiles(files));

    return "Pick a material for each mask, then import.";
  });

  #importHeightmap = (
    context: ExchangePanelContext,
    heightmap: ChosenHeightmap
  ): Promise<void> => this.#run(async() => {
    await context.exchange.importHeightmap(heightmap.image, this.rect, this.tier, this.range);
    this.heightmap = null;

    return "Heightmap imported.";
  });

  #importSplat = (
    context: ExchangePanelContext
  ): Promise<void> => this.#run(async() => {
    const masks = this.masks.flatMap(({ slot, image }) => (slot === null ? [] : [{ slot, image }]));
    await context.exchange.importSplat(this.rect, masks);
    this.masks = [];

    return "Splat map imported.";
  });

  async #run(
    work: () => Promise<string>
  ): Promise<void> {
    this.busy = true;
    this.status = { text: "Working…", failed: false };
    try {
      this.status = { text: await work(), failed: false };
    }
    catch (error) {
      if (!(error instanceof InvalidImageError)) {
        console.error("[terrain] Import or export failed.", error);
      }
      const text = error instanceof InvalidImageError ?
        error.message :
        "Import or export failed; see the console.";
      this.status = { text, failed: true };
    }
    finally {
      this.busy = false;
    }
  }
}

function readFiles(
  files: File[]
): Promise<ExchangeFile[]> {
  return Promise.all(files.map(async(file) => {
    return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
  }));
}

declare global {
  interface HTMLElementTagNameMap {
    "terrain-exchange-panel": ExchangePanel;
  }
}
