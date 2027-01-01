// Import Third-party Dependencies
import { createCaptureTarget } from "@jolly-pixel/three";
import type * as THREE from "three";
import type { ResolvedBlockDefinition } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type {
  BlockPreviewEntry,
  BlockPreviewMeshes
} from "../rendering/BlockPreviewMeshes.ts";
import type { BlockLibraryPreviews } from "./BlockLibraryPreviews.ts";
import type { BlockThumbnails } from "./thumbnails/BlockThumbnails.ts";
import { BlockGrid } from "./BlockGrid.ts";
import { CellCaptures } from "./CellCaptures.ts";
import {
  CellRepaints,
  type CellLook,
  type CellRange
} from "./CellRepaints.ts";
import { TurntableAngles } from "./TurntableAngles.ts";
import { Turntable } from "../../preview/Turntable.ts";
import {
  PREVIEW_REST_ANGLE,
  type PreviewAngle,
  type PreviewStage
} from "../../preview/PreviewStage.ts";

// CONSTANTS
const kSettleFrames = 6;
const kRotationStep = 0.005;

interface LiftedBlock {
  blockId: number;
  target: CanvasRenderingContext2D;
}

export class BlockLibraryRenderer extends Turntable {
  onLayoutChange: (() => void) | null = null;

  #layoutChanged = false;
  readonly #meshes: BlockPreviewMeshes;
  readonly #thumbnails: BlockThumbnails;
  readonly #stopWatchingThumbnails: () => void;
  readonly #cell: THREE.RenderTarget;
  #blocks: readonly ResolvedBlockDefinition[] = [];
  #selectedId: number | null = null;
  #hoveredId: number | null = null;
  #libraryHovered = false;
  #repaints = new CellRepaints<THREE.Mesh>();
  #captures = new CellCaptures();
  #capturing = new Set<number>();
  #capturingGhost = false;
  #angles = new TurntableAngles(PREVIEW_REST_ANGLE, kRotationStep);
  #grid = new BlockGrid(1, 1);
  #canvasWidth = 0;
  #canvasHeight = 0;
  #drawnCols = 0;
  #drawnRows = 0;
  #drawnCellSize = 0;
  #cellPixels = 0;
  #pendingCellSize = 0;
  #stableFrames = 0;
  #layoutDirty = true;
  #lifted: LiftedBlock | null = null;

  constructor(
    container: HTMLElement,
    stage: PreviewStage,
    previews: BlockLibraryPreviews
  ) {
    super(container, stage);
    this.#meshes = previews.meshes;
    this.#thumbnails = previews.thumbnails;
    this.#stopWatchingThumbnails = this.#thumbnails.subscribe(
      "loaded",
      () => this.wake()
    );
    this.#cell = createCaptureTarget();
    container.addEventListener("scroll", this.#onScroll, { passive: true });
  }

  get grid(): BlockGrid {
    return this.#grid;
  }

  get selectedId(): number | null {
    return this.#selectedId;
  }

  set selectedId(
    id: number | null
  ) {
    if (id !== this.#selectedId) {
      this.#selectedId = id;
      this.wake();
    }
  }

  get hoveredId(): number | null {
    return this.#hoveredId;
  }

  set hoveredId(
    id: number | null
  ) {
    if (id !== this.#hoveredId) {
      this.#hoveredId = id;
      this.wake();
    }
  }

  get libraryHovered(): boolean {
    return this.#libraryHovered;
  }

  set libraryHovered(
    hovered: boolean
  ) {
    if (hovered !== this.#libraryHovered) {
      this.#libraryHovered = hovered;
      this.wake();
    }
  }

  showBlocks(
    blocks: readonly ResolvedBlockDefinition[]
  ): void {
    this.#blocks = blocks;
    this.#layoutChanged = true;
    this.#angles.keep(blocks.map((block) => block.id));
    this.#relayout();
    this.wake();
  }

  blockAt(
    px: number,
    py: number
  ): number | null {
    const index = this.#grid.indexAt(px, py);

    return index === null ?
      null :
      this.#blocks[index]?.id ?? null;
  }

  lift(
    blockId: number,
    target: HTMLCanvasElement
  ): void {
    const context = target.getContext("2d");
    if (context === null) {
      return;
    }

    if (this.#lifted?.target === context) {
      this.#lifted.blockId = blockId;
    }
    else {
      this.#lifted = {
        blockId,
        target: context
      };
    }
    this.hoveredId = null;
    this.wake();
  }

  drop(): void {
    if (this.#lifted !== null) {
      this.#lifted = null;
      this.wake();
    }
  }

  override dispose(): void {
    this.#stopWatchingThumbnails();
    this.container.removeEventListener("scroll", this.#onScroll);
    this.#lifted = null;
    this.#cell.dispose();
    super.dispose();
  }

  protected override poll(): boolean {
    return this.#meshes.refresh();
  }

  protected override resized(): void {
    this.#layoutDirty = true;
    this.#layoutChanged = true;
  }

  protected override draw(): boolean {
    if (this.#layoutDirty) {
      this.#relayout();
    }
    const settling = this.#syncCanvasSize();
    if (this.#layoutChanged) {
      this.#layoutChanged = false;
      this.onLayoutChange?.();
    }
    if (this.#canvasWidth === 0 || this.#canvasHeight === 0) {
      return settling;
    }

    const entries = this.#blocks.map((block) => this.#meshes.entry(block));
    const prepared = this.stage.prepare(entries.map((entry) => entry.mesh));
    let busy = false;
    for (const { index, mode } of this.#repaints.due(entries, this.#visibleCells(), this.#cellLook)) {
      if (mode === "erase") {
        this.#captures.erase(index);
        this.#clearCell(index);
      }
      else if (mode === "spinning") {
        busy = true;
        if (prepared && !this.#capturing.has(index)) {
          this.#paintSpinningCell(index, entries[index]);
        }
      }
      else if (!this.#paintStillCell(index, entries[index], prepared)) {
        this.#repaints.forget(index);
        busy = true;
      }
    }

    if (prepared) {
      this.#drawLifted();
    }

    return settling || busy || this.#lifted !== null;
  }

  #visibleCells(): CellRange {
    const { cols, cellSize } = this.#grid;
    const scrollTop = this.container.scrollTop;
    const containerHeight = this.container.clientHeight;

    return {
      first: Math.floor(scrollTop / cellSize) * cols,
      last: (Math.ceil((scrollTop + containerHeight) / cellSize) * cols) - 1
    };
  }

  #paintSpinningCell(
    index: number,
    entry: BlockPreviewEntry
  ): void {
    const angle = this.#angles.advance(entry.block.id);
    this.#capture(index, entry.mesh, angle)
      .catch(() => void 0);
  }

  #paintStillCell(
    index: number,
    entry: BlockPreviewEntry,
    prepared: boolean
  ): boolean {
    const atRest = this.#angles.atRest(entry.block.id);
    if (atRest && this.#drawThumbnail(index, entry)) {
      return true;
    }
    if (!prepared) {
      return false;
    }

    this.#capture(index, entry.mesh, this.#angles.angleForBlock(entry.block.id))
      .then((image) => {
        if (image !== null && atRest) {
          this.#thumbnails.remember(entry, image);
        }
      })
      .catch(() => void 0);

    return true;
  }

  #drawThumbnail(
    index: number,
    entry: BlockPreviewEntry
  ): boolean {
    const thumbnail = this.#thumbnails.find(entry);
    if (thumbnail === undefined) {
      return false;
    }

    this.#captures.land(index, this.#captures.issue());
    const { x, y } = this.#cellOrigin(index);
    const pixels = this.#cellPixels;
    this.context?.clearRect(x, y, pixels, pixels);
    this.context?.drawImage(thumbnail, x, y, pixels, pixels);

    return thumbnail.width === pixels;
  }

  readonly #onScroll = (): void => {
    this.wake();
  };

  readonly #cellLook = (
    blockId: number
  ): CellLook => {
    if (blockId === this.#lifted?.blockId) {
      return "hidden";
    }

    const spinning = blockId === this.#hoveredId ||
      (this.#libraryHovered && blockId === this.#selectedId);

    return spinning ? "spinning" : "still";
  };

  async #capture(
    index: number,
    mesh: THREE.Mesh,
    angle: PreviewAngle
  ): Promise<ImageData | null> {
    const ticket = this.#captures.issue();
    const pixels = this.#cellPixels;
    this.#capturing.add(index);
    try {
      const image = await this.stage.capture(this.#cell, mesh, angle);
      if (!this.#captures.land(index, ticket) || image.width !== pixels) {
        return null;
      }

      const { x, y } = this.#cellOrigin(index);
      this.context?.putImageData(image, x, y);

      return image;
    }
    finally {
      this.#capturing.delete(index);
    }
  }

  #drawLifted(): void {
    const lifted = this.#lifted;
    if (lifted === null || this.#capturingGhost) {
      return;
    }

    const block = this.#blocks.find(
      (candidate) => candidate.id === lifted.blockId
    );
    if (block === undefined) {
      return;
    }

    const pixels = this.#cellPixels;
    this.#capturingGhost = true;
    this.stage.capture(
      this.#cell,
      this.#meshes.entry(block).mesh,
      this.#angles.advance(block.id)
    )
      .then((image) => {
        if (lifted !== this.#lifted || image.width !== pixels) {
          return;
        }

        const { canvas } = lifted.target;
        if (canvas.width !== pixels || canvas.height !== pixels) {
          canvas.width = pixels;
          canvas.height = pixels;
        }
        lifted.target.putImageData(image, 0, 0);
      })
      .finally(() => {
        this.#capturingGhost = false;
      });
  }

  #cellOrigin(
    index: number
  ): { x: number; y: number; } {
    const pixels = this.#cellPixels;

    return {
      x: (index % this.#drawnCols) * pixels,
      y: Math.floor(index / this.#drawnCols) * pixels
    };
  }

  #clearCell(
    index: number
  ): void {
    const { x, y } = this.#cellOrigin(index);
    this.context?.clearRect(x, y, this.#cellPixels, this.#cellPixels);
  }

  #relayout(): void {
    this.#layoutDirty = false;

    const style = getComputedStyle(this.container);
    const paddingH = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const grid = BlockGrid.fit(this.container.clientWidth - paddingH);

    this.#grid = grid;
  }

  #syncCanvasSize(): boolean {
    const { cols, cellSize } = this.#grid;
    const rows = this.#grid.rows(this.#blocks.length);
    const width = cols * cellSize;
    const height = rows * cellSize;
    if (width !== this.#canvasWidth || height !== this.#canvasHeight) {
      this.#canvasWidth = width;
      this.#canvasHeight = height;
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
    }

    const reflowed = cols !== this.#drawnCols ||
      rows !== this.#drawnRows;
    if (!reflowed) {
      if (cellSize === this.#drawnCellSize) {
        this.#stableFrames = 0;

        return false;
      }

      if (cellSize === this.#pendingCellSize) {
        this.#stableFrames++;
      }
      else {
        this.#pendingCellSize = cellSize;
        this.#stableFrames = 0;
      }
      if (this.#stableFrames < kSettleFrames) {
        return true;
      }
    }

    this.#drawnCols = cols;
    this.#drawnRows = rows;
    this.#drawnCellSize = cellSize;
    this.#cellPixels = cellSize * this.stage.pixelRatio;
    this.#stableFrames = 0;
    this.canvas.width = cols * this.#cellPixels;
    this.canvas.height = rows * this.#cellPixels;
    this.#cell.setSize(this.#cellPixels, this.#cellPixels);
    this.#captures.reset();
    this.#repaints.invalidate();

    return false;
  }
}
