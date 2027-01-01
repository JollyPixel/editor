// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type PropertyValues
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";
import type {
  PixelArtCanvas,
  PixelArtCanvasOptions,
  Mode
} from "@jolly-pixel/pixel-draw.renderer";
import {
  AmbientThemeController,
  LazyTemplate,
  resolveAmbientTheme,
  resolveThemeColor,
  themeStyles,
  THEME_MODES,
  type ResolvedThemeMode
} from "@jolly-pixel/ui";
import { StandalonePixelHistory } from "@jolly-pixel/asset.pixel-art/client";
import type { KeyBindingSettings } from "@jolly-pixel/controls";
import { is } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { ColorChangeDetail } from "../color/ColorSwatch.ts";
import { panelStyles } from "./PixelDrawPanel.styles.ts";
import { railButtonStyles } from "../shared/railButton.styles.ts";
import { iconStyles } from "../shared/icon.styles.ts";
import { UvToolbarController } from "../uv/UvToolbarController.ts";
import { UvNetController } from "../uv/nets/UvNetController.ts";
import type { UvNetLibrary } from "../uv/nets/UvNetLibrary.ts";
import { ViewOptionsController } from "./ViewOptionsController.ts";
import { SelectToolbarController } from "../tools/SelectToolbarController.ts";
import { TextureDropController } from "../textures/import/TextureDropController.ts";
import type { TextureFileDrop } from "../textures/import/TextureFileDrop.ts";
import { renderHistoryFileToolbar } from "./historyFileToolbar.ts";
import { renderBrushSizeOverlay } from "../tools/brushSizeOverlay.ts";
import { InkMenuController } from "../tools/InkMenuController.ts";
import type { PaletteRampSpace } from "../color/PaletteState.ts";
import { NormalMapController } from "../normal/NormalMapController.ts";
import { DockSlot } from "./DockSlot.ts";
import {
  ColorController,
  type ColorPickedDetail
} from "../color/ColorController.ts";
import {
  TextureAccess,
  type UvAccess
} from "../access/TextureAccess.ts";
import { TransientStatus } from "../shared/TransientStatus.ts";
import {
  applyToolOption,
  DEFAULT_TOOL_OPTIONS,
  readToolOptions,
  switchTool,
  type ToolOption
} from "../tools/toolOptions.ts";
import {
  TextureSet,
  type TextureChangeDetail
} from "../textures/TextureSet.ts";
import { TextureExporter } from "../textures/export/TextureExporter.ts";
import type {
  PixelDrawTextureOptions,
  TextureUpdate
} from "../textures/TextureEntry.ts";
import {
  TextureImporter,
  type TextureAddRequestDetail,
  type TextureImportPolicy
} from "../textures/import/TextureImporter.ts";
import {
  TextureTabStrip,
  type TextureCloseRequestDetail,
  type TextureEditRequestDetail,
  type TextureTabsMode,
  type TextureTabsVariant
} from "../textures/TextureTabStrip.ts";
import {
  CanvasKeyboardController,
  type CanvasHoverChangeDetail
} from "./CanvasKeyboardController.ts";
import type { PixelArtAction } from "../keybindings/PixelArtKeyBindings.ts";
import "../color/ColorPickerRail.ts";
import "../color/ColorDock.ts";
import "../color/ColorPickerPopover.ts";
import "../textures/resize/TextureSizePicker.ts";

// CONSTANTS
const kNoModes: ReadonlySet<Mode> = new Set();
const kDefaultTextureId = "default";
const kDefaultTextureName = "Texture";

export type ThemeMode = "light" | "dark" | "auto";

export interface AddTextureOptions {
  activate?: boolean;
}

export interface PixelDrawInitializeOptions extends PixelArtCanvasOptions {
  id?: string;
  name?: string;
  tooltip?: string;
}

export interface PixelDrawTexture {
  readonly id: string;
  readonly name: string;
  readonly tooltip: string;
  readonly disabled: boolean;
  readonly canvas: PixelArtCanvas;
}

@customElement("pixel-draw-panel")
export class PixelDrawPanel extends LitElement {
  static override styles = [
    themeStyles,
    iconStyles,
    railButtonStyles,
    panelStyles
  ];

  @property({ type: Boolean, attribute: "allow-uv-create-delete" })
  declare allowUvCreateDelete: boolean;

  @property({ type: Boolean, attribute: "uv-resize" })
  declare uvResize: boolean;

  @property({ type: Number, attribute: "uv-overflow" })
  declare uvOverflow: number;

  @property({ type: Boolean, attribute: "texture-resizable" })
  declare textureResizable: boolean;

  @property({
    type: String,
    reflect: true,
    attribute: "uv-access",
    converter: {
      fromAttribute(value) {
        return (value !== null && TextureAccess.isUvAccess(value)) ? value : "edit";
      }
    }
  })
  declare uvAccess: UvAccess;

  @property({
    type: String,
    reflect: true,
    converter: {
      fromAttribute(value) {
        return is.member(value, THEME_MODES) ? value : "auto";
      }
    }
  })
  declare theme: ThemeMode;

  @property({ type: Boolean, reflect: true, attribute: "color-docked" })
  declare colorDocked: boolean;

  @property({ type: Boolean, reflect: true, attribute: "normal-map" })
  declare normalMap: boolean;

  @property({
    type: String,
    reflect: true,
    attribute: "texture-import-policy",
    converter: {
      fromAttribute(value) {
        return TextureImporter.parsePolicy(value) ?? "replace";
      }
    }
  })
  declare textureImportPolicy: TextureImportPolicy;

  @property({ type: Boolean, attribute: "textures-closable" })
  declare texturesClosable: boolean;

  @property({
    type: String,
    reflect: true,
    attribute: "texture-tabs",
    converter: {
      fromAttribute(value) {
        return value === "always" ? "always" : "auto";
      }
    }
  })
  declare textureTabs: TextureTabsMode;

  @property({ type: Boolean, attribute: "textures-addable" })
  declare texturesAddable: boolean;

  @property({ type: Boolean, attribute: "textures-editable" })
  declare texturesEditable: boolean;

  @property({ type: String, attribute: "texture-add-label" })
  declare textureAddLabel: string;

  @property({ type: String, attribute: "texture-tabs-variant" })
  declare textureTabsVariant: TextureTabsVariant;

  @property({ type: Boolean, attribute: "texture-tabs-line" })
  declare textureTabsLine: boolean;

  @property({ type: Boolean, attribute: "grid-size-locked" })
  declare gridSizeLocked: boolean;

  @property({ attribute: false })
  declare fileDrops: readonly TextureFileDrop[];

  @property({ type: String, attribute: "ramp-space" })
  declare rampSpace: PaletteRampSpace;

  readonly #status = new TransientStatus(this);
  readonly #dialogs = new LazyTemplate(this, () => Promise.all([
    import("../textures/dialogs/ClearTextureDialog.ts"),
    import("../textures/dialogs/ImportTextureDialog.ts"),
    import("../uv/nets/UvNetDialog.ts")
  ]));
  readonly #textures = new TextureSet(
    this,
    () => this.#element(".canvas-host")
  );
  readonly #tabs = new TextureTabStrip(this, this.#textures);
  readonly #importer = new TextureImporter(this, {
    textures: this.#textures,
    status: this.#status,
    policy: () => this.textureImportPolicy,
    dialog: () => this.#dialogs.query("import-texture-dialog")
  });
  readonly #activeCanvas = (): PixelArtCanvas | null => this.canvasManager;
  readonly #uvNets = new UvNetController(this, {
    canvas: this.#activeCanvas,
    dialog: () => this.#dialogs.query("uv-net-dialog"),
    adopt: (net) => {
      this.#textures.configureCanvases({ uvNet: net });
    }
  });
  readonly #uvToolbar = new UvToolbarController(
    this,
    this.#activeCanvas,
    this.#uvNets
  );
  readonly #viewOptions = new ViewOptionsController(
    this,
    this.#activeCanvas
  );
  readonly #inkMenu = new InkMenuController(this);
  readonly #selectToolbar = new SelectToolbarController(
    this,
    this.#activeCanvas,
    this.#textures
  );
  readonly #textureDrop = new TextureDropController(this, {
    canvas: this.#activeCanvas,
    importer: this.#importer,
    fileDrops: () => this.fileDrops
  });
  readonly #exporter = new TextureExporter(this, {
    canvas: this.#activeCanvas,
    normalMap: () => this.normalMap
  });
  readonly #colors = new ColorController(
    this,
    this.#activeCanvas,
    this.#textures,
    {
      notify: (message) => this.#status.set(message),
      rampSpace: () => this.rampSpace
    }
  );
  readonly #docks = new DockSlot(this, () => this.#syncColorDocked());
  readonly #normalMaps = new NormalMapController(this, {
    canvas: this.#activeCanvas,
    canvases: () => [...this.#textures].map((entry) => entry.canvas),
    docks: this.#docks,
    events: this.#textures,
    locked: () => !this.#textures.activeAccess.normalMap
  });
  readonly #keyboard = new CanvasKeyboardController(
    this,
    () => this.canvasManager?.shortcuts ?? null,
    {
      stepPalette: (offset) => this.#colors.stepPaletteColor(offset),
      switchTool: (mode) => this.#useTool(
        mode,
        (canvas) => switchTool(canvas, mode)
      ),
      armPicker: () => this.#useTool(
        "paint",
        (canvas) => applyToolOption(canvas, {
          name: "pickColor",
          value: true
        })
      )
    }
  );
  readonly #ambientTheme = new AmbientThemeController(this, {
    onChange: (mode) => this.#adoptAmbientTheme(mode)
  });

  #baseOptions: PixelArtCanvasOptions | null = null;
  #canvasHostObserver: ResizeObserver | null = null;

  constructor() {
    super();
    this.allowUvCreateDelete = false;
    this.uvResize = false;
    this.uvOverflow = 0;
    this.textureResizable = false;
    this.uvAccess = "edit";
    this.theme = "auto";
    this.colorDocked = false;
    this.normalMap = false;
    this.textureImportPolicy = "replace";
    this.texturesClosable = true;
    this.textureTabs = "auto";
    this.texturesAddable = false;
    this.texturesEditable = false;
    this.textureAddLabel = "Add texture";
    this.textureTabsVariant = "default";
    this.textureTabsLine = false;
    this.gridSizeLocked = false;
    this.fileDrops = [];
    this.rampSpace = "oklab";
    this.#textures.subscribe("active-change", () => {
      this.#status.clear();
      this.#uvNets.followActiveTexture();
      this.dispatchEvent(new Event("canvas-change"));
    });
  }

  get keyBindings(): KeyBindingSettings<PixelArtAction> {
    return this.#keyboard.keyBindings;
  }

  set keyBindings(
    keyBindings: KeyBindingSettings<PixelArtAction>
  ) {
    this.#keyboard.keyBindings = keyBindings;
  }

  get uvNets(): UvNetLibrary {
    return this.#uvNets.library;
  }

  set uvNets(
    library: UvNetLibrary
  ) {
    this.#uvNets.library = library;
  }

  get canvasManager(): PixelArtCanvas | null {
    return this.#textures.active?.canvas ?? null;
  }

  get textures(): PixelDrawTexture[] {
    return [...this.#textures].map((entry) => {
      return {
        id: entry.id,
        name: entry.name,
        tooltip: entry.tooltip,
        disabled: entry.disabled,
        canvas: entry.canvas
      };
    });
  }

  get resolvedTheme(): ResolvedThemeMode {
    return this.theme === "auto" ? resolveAmbientTheme(this) : this.theme;
  }

  get activeTextureId(): string | null {
    return this.#textures.active?.id ?? null;
  }

  set activeTextureId(
    id: string
  ) {
    this.#textures.activate(id, "api");
  }

  override connectedCallback() {
    super.connectedCallback();
    this.addEventListener("colorpicked", this.#onColorPicked);
    this.#ambientTheme.follow();
    this.#observeCanvasHost();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener("colorpicked", this.#onColorPicked);
    this.#canvasHostObserver?.disconnect();
    this.#canvasHostObserver = null;
    queueMicrotask(() => {
      if (!this.isConnected) {
        this.#destroyTextures();
      }
    });
  }

  override willUpdate(
    changedProperties: PropertyValues<this>
  ): void {
    if (changedProperties.has("colorDocked")) {
      this.#docks.toggle("color", this.colorDocked);
    }
    if (changedProperties.has("normalMap") && !this.normalMap) {
      this.#normalMaps.disable();
    }
    if (changedProperties.has("uvAccess")) {
      this.#textures.uvAccess = this.uvAccess;
    }
    if (changedProperties.has("uvResize")) {
      this.#textures.configureCanvases({ uvResizable: this.uvResize });
    }
    if (changedProperties.has("uvOverflow")) {
      this.#textures.configureCanvases({ uvOverflow: this.uvOverflow });
    }
    this.#colors.paletteLocked = !this.#textures.activeAccess.palette;
  }

  override firstUpdated(
    changedProperties: PropertyValues<this>
  ): void {
    super.firstUpdated(changedProperties);
    this.#observeCanvasHost();
  }

  override updated(
    changedProperties: PropertyValues<this>
  ): void {
    super.updated(changedProperties);
    if (changedProperties.has("theme")) {
      this.#onThemeChange();
    }
  }

  async initialize(
    options: PixelDrawInitializeOptions = {}
  ): Promise<PixelArtCanvas> {
    const {
      id = kDefaultTextureId,
      name = kDefaultTextureName,
      tooltip,
      ...canvasOptions
    } = options;
    this.#destroyTextures();
    await this.configure(canvasOptions);
    const canvas = this.addTexture({
      ...canvasOptions,
      id,
      name,
      tooltip
    });
    await this.updateComplete;

    return canvas;
  }

  async configure(
    options: PixelArtCanvasOptions = {}
  ): Promise<void> {
    await this.updateComplete;
    this.#baseOptions = {
      history: new StandalonePixelHistory(),
      ...options
    };
  }

  addTexture(
    options: PixelDrawTextureOptions,
    addOptions: AddTextureOptions = {}
  ): PixelArtCanvas {
    if (this.#baseOptions === null) {
      throw new Error("PixelDrawPanel: call configure() before addTexture()");
    }

    const first = this.canvasManager === null;
    const fresh = first && !this.#textures.carriesSettings;
    const { canvas } = this.#textures.create(
      {
        ...this.#baseOptions,
        ...options
      },
      addOptions.activate ?? true
    );
    if (fresh && this.canvasManager !== null) {
      this.#colors.adopt();
    }
    if (first && this.canvasManager !== null) {
      void this.updateComplete.then(() => this.setAttribute("data-ready", ""));
    }

    return canvas;
  }

  removeTexture(
    id: string
  ): void {
    this.#textures.remove(id);
  }

  renameTexture(
    id: string,
    name: string
  ): void {
    this.updateTexture(id, { name });
  }

  updateTexture(
    id: string,
    changes: TextureUpdate
  ): void {
    this.#textures.update(id, changes);
  }

  onResize(): void {
    this.canvasManager?.onResize();
  }

  announce(
    message: string
  ): void {
    this.#status.set(message);
  }

  #element(
    selector: string
  ): HTMLElement {
    const element = this.renderRoot.querySelector<HTMLElement>(selector);
    if (element === null) {
      throw new Error(`PixelDrawPanel: ${selector} element not found`);
    }

    return element;
  }

  #observeCanvasHost(): void {
    if (
      this.#canvasHostObserver !== null ||
      typeof ResizeObserver === "undefined"
    ) {
      return;
    }

    const canvasHostEl = this.renderRoot.querySelector(".canvas-host");
    if (canvasHostEl === null) {
      return;
    }

    this.#canvasHostObserver = new ResizeObserver(() => this.onResize());
    this.#canvasHostObserver.observe(canvasHostEl);
  }

  #destroyTextures(): void {
    this.#textures.clear();
    this.#baseOptions = null;
  }

  readonly #onColorPicked = (
    event: CustomEvent<ColorPickedDetail>
  ): void => {
    this.#colors.onColorPicked(event.detail);
  };

  #onThemeChange(): void {
    this.#syncCanvasBackground();
    this.dispatchEvent(new CustomEvent<ResolvedThemeMode>("theme-change", {
      bubbles: true,
      composed: true,
      detail: this.resolvedTheme
    }));
  }

  #syncColorDocked(): void {
    const docked = this.#docks.isOpen("color");
    this.#colors.docked = docked;
    if (docked === this.colorDocked) {
      return;
    }

    this.colorDocked = docked;
    this.dispatchEvent(new CustomEvent<boolean>("color-docked-change", {
      bubbles: true,
      composed: true,
      detail: docked
    }));
  }

  #editCanvas(
    edit: (canvas: PixelArtCanvas) => void
  ): void {
    const canvas = this.canvasManager;
    if (canvas) {
      edit(canvas);
      this.requestUpdate();
    }
  }

  #useTool(
    mode: Mode,
    use: (canvas: PixelArtCanvas) => void
  ): boolean {
    const canvas = this.canvasManager;
    if (
      canvas === null ||
      !this.#textures.activeAccess.allows(mode, canvas)
    ) {
      return false;
    }

    this.#editCanvas(use);

    return true;
  }

  #adoptAmbientTheme(
    mode: ResolvedThemeMode
  ): void {
    this.dataset.ambientTheme = mode;
    if (this.hasUpdated && this.theme === "auto") {
      this.#onThemeChange();
    }
  }

  #syncCanvasBackground(): void {
    const backgroundColor = resolveThemeColor(this, "--color-canvas-bg");
    if (backgroundColor) {
      this.#textures.configureCanvases({ backgroundColor });
    }
  }

  override render() {
    const canvas = this.canvasManager;
    const mode = canvas?.mode ?? "paint";
    const isBrushMode = mode === "paint" || mode === "erase";
    const isInkMode = mode === "paint" || mode === "fill";
    const access = this.#textures.activeAccess;
    const normalMaps = this.normalMap ? this.#normalMaps : null;

    return html`
      <div class="rail" part="rail">
        ${this.#tabs.renderLineToggle()}
        <mode-rail
          .mode=${mode}
          .options=${canvas ? readToolOptions(canvas) : DEFAULT_TOOL_OPTIONS}
          .uvMode=${access.uvMode}
          .fillClip=${access.fillClip}
          .unavailableModes=${canvas?.unavailableModes ?? kNoModes}
          .shortcuts=${this.#keyboard.labels}
          @mode-change=${(event: CustomEvent<Mode>) => {
            this.#editCanvas((target) => {
              target.mode = event.detail;
            });
          }}
          @tool-option-change=${(event: CustomEvent<ToolOption>) => {
            this.#editCanvas((target) => applyToolOption(target, event.detail));
          }}
        ></mode-rail>

        <div class="rail-divider"></div>

        <color-picker-rail
          part="color-picker"
          .foreground=${this.#colors.foreground}
          .background=${this.#colors.background}
          .docked=${this.colorDocked}
          @foreground-change=${(event: CustomEvent<ColorChangeDetail>) => {
            this.#colors.changeForeground(event.detail);
          }}
          @background-change=${(event: CustomEvent<ColorChangeDetail>) => {
            this.#colors.changeBackground(event.detail);
          }}
          @swap=${() => this.#colors.swap()}
          @dock-toggle=${() => this.#docks.toggle("color")}
        ></color-picker-rail>
      </div>

      <div class="canvas-area" part="canvas-area">
        ${this.#tabs.render()}
        <div
          class="stage"
          part="stage"
          @dragenter=${this.#textureDrop.onDragOver}
          @dragover=${this.#textureDrop.onDragOver}
          @dragleave=${this.#textureDrop.onDragLeave}
          @drop=${this.#textureDrop.onDrop}
        >
          <div
            class="canvas-host"
            part="canvas-host"
            @mouseenter=${() => this.#keyboard.hover(true)}
            @mouseleave=${() => this.#keyboard.hover(false)}
          ></div>
          ${this.#importer.busy.render()}
          ${this.#textureDrop.render()}
          <div
            class="drop-status"
            part="drop-status"
            aria-live="polite"
            aria-atomic="true"
          >${this.#status.value}</div>
          <div class="top-row" part="top-row">
            ${canvas && isBrushMode ?
              renderBrushSizeOverlay(canvas, () => this.requestUpdate()) :
              nothing}
            ${canvas && isInkMode ?
              this.#inkMenu.render(canvas) :
              nothing}
            ${this.#selectToolbar.render(mode === "select")}
            ${this.#uvToolbar.render(
              mode === "uv" && access.uvMode,
              this.allowUvCreateDelete && access.uvStructure,
              normalMaps?.renderOverrideButton() ?? nothing
            )}
            ${this.#viewOptions.render({
              regions: access.regionVisibility,
              gridSnap: access.uvMode,
              gridSizeLocked: this.gridSizeLocked
            })}
          </div>
          ${renderHistoryFileToolbar({
            canvas: this.#activeCanvas,
            importer: this.#importer,
            exporter: this.#exporter,
            clearDialog: () => this.#dialogs.query("clear-texture-dialog"),
            viewOnly: access.viewOnly,
            trailing: [
              this.textureResizable && canvas ? html`
                <texture-size-picker
                  part="texture-size-picker"
                  .canvas=${canvas}
                  ?disabled=${canvas.pixelsReadOnly}
                ></texture-size-picker>
              ` : nothing,
              normalMaps?.renderViewSwitch() ?? nothing
            ]
          })}
        </div>
        <div class="dock-slot" part="dock-slot">
          ${this.#colors.renderDock()}${normalMaps?.renderDock() ?? nothing}
        </div>
      </div>
      ${this.#colors.renderPopover()}
      ${this.#dialogs.render(() => html`
        <clear-texture-dialog></clear-texture-dialog>
        <import-texture-dialog></import-texture-dialog>
        <uv-net-dialog></uv-net-dialog>
      `)}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "pixel-draw-panel": PixelDrawPanel;
  }

  interface HTMLElementEventMap {
    colorpicked: CustomEvent<ColorPickedDetail>;
    "canvas-hover-change": CustomEvent<CanvasHoverChangeDetail>;
    "color-docked-change": CustomEvent<boolean>;
    "texture-add-request": CustomEvent<TextureAddRequestDetail>;
    "texture-change": CustomEvent<TextureChangeDetail>;
    "texture-close-request": CustomEvent<TextureCloseRequestDetail>;
    "texture-create-request": CustomEvent<undefined>;
    "texture-edit-request": CustomEvent<TextureEditRequestDetail>;
    "texture-tabs-line-change": CustomEvent<boolean>;
    "theme-change": CustomEvent<ResolvedThemeMode>;
  }
}
