// Import Third-party Dependencies
import type { StudioSnapshotView } from "@jolly-pixel/server";

// CONSTANTS
const kMaxColumnsInRow = 3;
const kBackground = "#777777";
const kSeparator = "#202020";
const kLabelBackground = "rgba(0, 0, 0, 0.6)";
const kLabelColor = "#ffffff";
const kLabelPadding = 4;
const kMinFontSize = 12;
const kCellsPerFontSize = 24;
const kLabels: Readonly<Record<StudioSnapshotView, string>> = {
  editor: "editor",
  iso: "iso",
  front: "front (+Z)",
  back: "back (-Z)",
  left: "left (-X)",
  right: "right (+X)",
  top: "top (+Y)"
};

export interface SnapshotTile {
  readonly view: StudioSnapshotView;
  readonly image: Uint8Array<ArrayBuffer>;
}

export interface SheetImage {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

export interface SheetCell {
  readonly x: number;
  readonly y: number;
}

interface DrawnTile {
  readonly view: StudioSnapshotView;
  readonly bitmap: ImageBitmap;
}

export class SnapshotSheet {
  readonly count: number;
  readonly columns: number;
  readonly rows: number;
  readonly cell: number;

  constructor(
    count: number,
    size: number
  ) {
    this.count = Math.max(1, Math.floor(count));
    this.columns = this.count <= kMaxColumnsInRow ?
      this.count :
      Math.ceil(Math.sqrt(this.count));
    this.rows = Math.ceil(this.count / this.columns);
    this.cell = Math.floor(size / this.columns);
  }

  get width(): number {
    return this.columns * this.cell;
  }

  get height(): number {
    return this.rows * this.cell;
  }

  cellAt(
    index: number
  ): SheetCell {
    return {
      x: (index % this.columns) * this.cell,
      y: Math.floor(index / this.columns) * this.cell
    };
  }

  async compose(
    tiles: readonly SnapshotTile[]
  ): Promise<SheetImage> {
    const drawn = await Promise.all(tiles.map(async(tile): Promise<DrawnTile> => {
      return {
        view: tile.view,
        bitmap: await createImageBitmap(new Blob([tile.image], { type: "image/png" }))
      };
    }));
    try {
      const canvas = drawn.length === 1 ?
        this.#single(drawn[0].bitmap) :
        this.#grid(drawn);
      const blob = await canvas.convertToBlob({ type: "image/png" });

      return {
        bytes: new Uint8Array(await blob.arrayBuffer()),
        width: canvas.width,
        height: canvas.height
      };
    }
    finally {
      for (const { bitmap } of drawn) {
        bitmap.close();
      }
    }
  }

  #single(
    bitmap: ImageBitmap
  ): OffscreenCanvas {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = context2d(canvas);
    context.fillStyle = kBackground;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);

    return canvas;
  }

  #grid(
    drawn: readonly DrawnTile[]
  ): OffscreenCanvas {
    const canvas = new OffscreenCanvas(this.width, this.height);
    const context = context2d(canvas);
    context.fillStyle = kSeparator;
    context.fillRect(0, 0, canvas.width, canvas.height);
    drawn.forEach((tile, index) => this.#drawCell(context, index, tile));

    return canvas;
  }

  #drawCell(
    context: OffscreenCanvasRenderingContext2D,
    index: number,
    { view, bitmap }: DrawnTile
  ): void {
    const { x, y } = this.cellAt(index);
    const inner = this.cell - 2;
    context.fillStyle = kBackground;
    context.fillRect(x + 1, y + 1, inner, inner);

    const scale = Math.min(inner / bitmap.width, inner / bitmap.height);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    context.drawImage(
      bitmap,
      x + 1 + Math.round((inner - width) / 2),
      y + 1 + Math.round((inner - height) / 2),
      width,
      height
    );

    const label = kLabels[view];
    const fontSize = Math.max(kMinFontSize, Math.round(this.cell / kCellsPerFontSize));
    context.font = `${fontSize}px sans-serif`;
    context.textBaseline = "top";
    const labelWidth = context.measureText(label).width + (kLabelPadding * 2);
    context.fillStyle = kLabelBackground;
    context.fillRect(x + 1, y + 1, labelWidth, fontSize + (kLabelPadding * 2));
    context.fillStyle = kLabelColor;
    context.fillText(label, x + 1 + kLabelPadding, y + 1 + kLabelPadding);
  }
}

function context2d(
  canvas: OffscreenCanvas
): OffscreenCanvasRenderingContext2D {
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("No 2D context to compose the snapshot.");
  }

  return context;
}
