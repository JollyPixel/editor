// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";

// Import Internal Dependencies
import type { Dock } from "./Dock.ts";
import {
  DockLayoutDragController,
  type ExtractGrab
} from "./DockLayoutDragController.ts";
import {
  emitContainerEvent,
  type PaneFoldersDetail,
  type PaneMoveDetail
} from "../events.ts";
import type { Floating } from "../floating/Floating.ts";
import type {
  DeclaredLayout,
  LayoutChange,
  LayoutSnapshot,
  PanePlacement
} from "./layout.ts";
import { LayoutProjection } from "./LayoutProjection.ts";
import { PaneLayout } from "./PaneLayout.ts";
import { PaneStepper } from "./PaneStepper.ts";
import { extractSize } from "./extractSize.ts";
import type {
  PaneDragDetail,
  PaneElement
} from "../pane/Pane.ts";
import { isPaneGroup } from "../pane-group/PaneGroup.ts";
import { clampToViewport } from "../../core/geometry/clampToViewport.ts";
import { defaultStorageAdapter } from "../../core/storage/defaultStorage.ts";
import { pageNamespace } from "../../core/storage/keys.ts";
import type { StorageAdapter } from "../../core/storage/StorageAdapter.ts";

// CONSTANTS
const kGrabInset = 24;
const kDockStates = ["side", "collapsed", "empty", "overlay"];

@customElement("jolly-dock-layout")
export class DockLayout extends LitElement {
  static override styles = css`
    :host {
      display: contents;
    }

    :host([left-docked]) ::slotted(:not(jolly-dock, jolly-floating)) {
      --jolly-edge-start: 0px;
    }

    :host([right-docked]) ::slotted(:not(jolly-dock, jolly-floating)) {
      --jolly-edge-end: 0px;
    }
  `;

  @property({ type: String, attribute: "storage-key" })
  declare storageKey: string;

  @property({ attribute: false })
  declare storage: StorageAdapter;

  #declared: DeclaredLayout | null = null;
  #layout = PaneLayout.EMPTY;
  #projection = new LayoutProjection(this);
  #drag = new DockLayoutDragController({
    docks: () => this.docks(),
    dock: (pane, target, index) => {
      this.#commit(this.#layout.move(
        pane.layoutKey,
        {
          dock: target.dock.layoutKey,
          column: target.column
        },
        index
      ));
    },
    stack: (pane, target, slot, index) => {
      this.#commit(this.#layout.stack(
        pane.layoutKey,
        {
          dock: target.dock.layoutKey,
          column: target.column
        },
        slot,
        index
      ));
    },
    extract: (pane, grab) => this.#extract(pane, grab),
    place: (pane, frame) => this.#place(pane, frame)
  });
  #applying = false;
  #saveQueued = false;
  #keyboardOrigin: PaneLayout | null = null;
  #visibility = new Map<string, boolean>();
  #dockStates = new MutationObserver(() => this.#reflectDocked());

  constructor() {
    super();

    this.storageKey = "";
    this.storage = defaultStorageAdapter();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#dockStates.observe(this, {
      subtree: true,
      attributeFilter: kDockStates
    });
    this.#reflectDocked();
    this.addEventListener("jolly-pane-drag", this.#onPaneDrag);
    this.addEventListener("jolly-pane-move", this.#onPaneMove);
    this.addEventListener("jolly-pane-folders", this.#onPaneFolders);
    this.addEventListener("jolly-layout-dirty", this.#onLayoutChange);
  }

  override disconnectedCallback(): void {
    this.removeEventListener("jolly-pane-drag", this.#onPaneDrag);
    this.removeEventListener("jolly-pane-move", this.#onPaneMove);
    this.removeEventListener("jolly-pane-folders", this.#onPaneFolders);
    this.removeEventListener("jolly-layout-dirty", this.#onLayoutChange);
    this.#drag.cancel();
    this.#dockStates.disconnect();
    super.disconnectedCallback();
  }

  override render(): TemplateResult {
    return html`<slot @slotchange=${this.#onSlotChange}></slot>`;
  }

  protected override firstUpdated(): void {
    this.#declared = this.#projection.readDeclared();
    const stored = PaneLayout.parse(this.storage.get(this.#namespace()));
    this.#layout = (stored ?? PaneLayout.EMPTY).reconcile(this.#declared);
    this.#project();
  }

  docks(): Dock[] {
    return [...this.querySelectorAll("jolly-dock")].filter(
      (dock) => dock.closest("jolly-dock-layout") === this
    );
  }

  panes(): PaneElement[] {
    return [...this.querySelectorAll("jolly-pane")].filter(
      (pane) => pane.closest("jolly-dock-layout") === this
    );
  }

  sync(): void {
    if (this.#applying) {
      return;
    }

    this.#layout = this.#layout.reconcile(
      this.#projection.readDeclared()
    );
    this.#project();
  }

  resetLayout(): void {
    this.storage.set(this.#namespace(), "");
    this.#layout = PaneLayout.EMPTY.reconcile(
      this.#declared ?? this.#projection.readDeclared()
    );
    this.#project();
    emitContainerEvent(this, "jolly-layout-change", {
      snapshot: this.#layout.snapshot()
    });
  }

  snapshot(): LayoutSnapshot {
    return this.#layout.snapshot();
  }

  placement(
    pane: string
  ): PanePlacement | null {
    return this.#layout.placement(pane);
  }

  paneVisible(
    pane: string
  ): boolean {
    return this.#layout.isVisible(pane);
  }

  showPane(
    pane: string
  ): void {
    const next = this.#layout.apply({
      type: "group",
      pane
    });
    if (next !== this.#layout) {
      this.#commit(next);
    }
  }

  activePanes(): string[] {
    return this.#layout.activePanes();
  }

  previewPanes(
    panes: Iterable<string>
  ): void {
    let next = this.#layout;
    for (const pane of panes) {
      next = next.apply({
        type: "group",
        pane
      });
    }
    if (next !== this.#layout) {
      this.#transition(next);
    }
  }

  #onSlotChange = () => {
    this.#reflectDocked();
    if (this.#applying || !this.hasUpdated) {
      return;
    }

    this.sync();
  };

  #reflectDocked(): void {
    for (const side of ["left", "right"]) {
      const docked = this.querySelector(
        `:scope > jolly-dock[side="${side}"]:not([collapsed], [empty], [overlay])`
      );
      this.toggleAttribute(`${side}-docked`, docked !== null);
    }
  }

  #onLayoutChange = (
    event: CustomEvent<LayoutChange>
  ) => {
    if (this.#applying) {
      return;
    }

    this.#layout = this.#layout.apply(event.detail);
    this.#emitVisibility();
    if (this.#saveQueued) {
      return;
    }

    this.#saveQueued = true;
    queueMicrotask(() => {
      this.#saveQueued = false;
      this.#save();
    });
  };

  #onPaneFolders = (
    event: CustomEvent<PaneFoldersDetail>
  ) => {
    event.stopPropagation();
    this.#projection.applyFolders(event.detail.pane, this.#layout);
  };

  #onPaneDrag = (
    event: CustomEvent<PaneDragDetail>
  ) => {
    if (this.#drag.active) {
      return;
    }

    event.stopPropagation();
    this.#drag.start(event.detail);
  };

  #onPaneMove = (
    event: CustomEvent<PaneMoveDetail>
  ) => {
    event.stopPropagation();
    const { pane, command } = event.detail;
    const label = pane.heading || pane.layoutKey;

    if (command === "start") {
      this.#keyboardOrigin = this.#layout;
      pane.announce(`${label} grabbed`);

      return;
    }
    if (command === "cancel") {
      if (this.#keyboardOrigin !== null) {
        this.#transition(this.#keyboardOrigin);
        this.#refocus(pane, false);
      }
      this.#keyboardOrigin = null;
      pane.announce(`${label} movement cancelled`);

      return;
    }
    if (command === "finish") {
      this.#keyboardOrigin = null;
      this.#save();
      pane.announce(`${label} dropped`);

      return;
    }

    const stepper = new PaneStepper(this.docks());
    const next = stepper.step(this.#layout, pane.layoutKey, command);
    if (next !== this.#layout) {
      this.#transition(next);
    }

    this.#refocus(pane, true);
    pane.announce(stepper.describe(this.#layout, pane.layoutKey, label));
  };

  #refocus(
    pane: PaneElement,
    grabbed: boolean
  ): void {
    const parent = pane.parentElement;
    const group = parent !== null && isPaneGroup(parent) ? parent : null;
    for (const candidate of this.querySelectorAll("jolly-pane-group")) {
      if (candidate !== group) {
        candidate.releaseMoveHandle();
      }
    }
    if (group === null) {
      void pane.focusMoveHandle(grabbed);
    }
    else {
      pane.releaseMoveHandle();
      void group.focusMoveHandle(pane.layoutKey, grabbed);
    }
  }

  #extract(
    pane: PaneElement,
    grab: ExtractGrab
  ): void {
    const group = pane.parentElement;
    const { width, height } = extractSize({
      remembered: this.#layout.geometry(pane.layoutKey),
      preferred: {
        width: pane.floatWidth,
        height: pane.floatHeight
      },
      measured: pane.getBoundingClientRect(),
      fallback: group !== null && isPaneGroup(group) ?
        group.getBoundingClientRect() :
        {
          width: 0,
          height: 0
        }
    });
    let x = grab.x - Math.min(grab.offsetX, Math.max(width - kGrabInset, 0));
    let y = grab.y - Math.min(grab.offsetY, Math.max(height - kGrabInset, 0));

    const view = this.ownerDocument.defaultView;
    if (view !== null) {
      ({ x, y } = clampToViewport({
        x,
        y,
        rect: {
          width,
          height
        },
        viewport: {
          width: view.innerWidth,
          height: view.innerHeight
        }
      }));
    }

    this.#commit(this.#layout.float(
      pane.layoutKey,
      {
        x,
        y,
        width,
        height
      }
    ));
  }

  #place(
    pane: PaneElement,
    frame: Floating
  ): void {
    this.#commit(this.#layout.apply(
      {
        type: "floating",
        pane: pane.layoutKey,
        geometry: {
          x: frame.x,
          y: frame.y
        }
      }
    ));
  }

  #commit(
    layout: PaneLayout
  ): void {
    this.#transition(layout);
    this.#save();
  }

  #transition(
    layout: PaneLayout
  ): void {
    this.#layout = layout;
    this.#project();
  }

  #project(): void {
    this.#applying = true;
    try {
      this.#projection.apply(this.#layout);
    }
    finally {
      this.#applying = false;
    }
    this.#emitVisibility();
  }

  #emitVisibility(): void {
    for (const pane of this.panes()) {
      const key = pane.layoutKey;
      const visible = this.#layout.isVisible(key);
      if (this.#visibility.get(key) === visible) {
        continue;
      }

      this.#visibility.set(key, visible);
      emitContainerEvent(pane, "jolly-pane-visibility", {
        pane: key,
        visible
      });
    }
  }

  #save(): void {
    this.storage.set(
      this.#namespace(),
      this.#layout.serialize()
    );
    emitContainerEvent(this, "jolly-layout-change", {
      snapshot: this.#layout.snapshot()
    });
  }

  #namespace(): string {
    return pageNamespace(this.storageKey, "jolly-dock-layout");
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-dock-layout": DockLayout;
  }
}
