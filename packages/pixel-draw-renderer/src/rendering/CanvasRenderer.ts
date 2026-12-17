// Import Third-party Dependencies
import { Color } from "@jolly-pixel/color";
import type { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { createCanvas2D } from "./Canvas2D.ts";
import type { ByteColorInput } from "../types.ts";
import type { CanvasBuffer } from "../buffer/CanvasBuffer.ts";
import type { GridLines } from "../grid/GridLines.ts";
import type { DefaultViewport } from "./Viewport.ts";
import { SelectionEraseColor } from "../selection/SelectionEraseColor.ts";
import {
  FloatingSelection
} from "./compositing/FloatingSelection.ts";
import {
  PeerStrokes
} from "./presence/PeerStrokes.ts";
import {
  PeerFloatingSelections
} from "./presence/PeerFloatingSelections.ts";

interface ContentLayer extends Pick<Emitter<{ changed: () => void; }>, "on" | "off"> {
  readonly isActive: boolean;
  draw(ctx: CanvasRenderingContext2D): void;
}

export interface CanvasRendererOptions {
  viewport: DefaultViewport;
  canvasBuffer: CanvasBuffer;
  gridLines: GridLines;
  /**
   * Checkerboard square size.
   * @default 8
   */
  bgSquareSize?: number;
  /**
   * Checkerboard colors.
   * @default { odd: "#999", even: "#666" }
   */
  bgColors?: {
    odd: ByteColorInput;
    even: ByteColorInput;
  };
  /**
   * Transparent-pixel background color.
   * @default "#555555"
   */
  backgroundColor?: ByteColorInput;
  /**
   * Explicit fill for a peer's vacated selection-move footprint, mirroring
   * `PixelArtCanvasOptions.select.eraseColor` so both clients blank it equally.
   * @default dominant neighbor color
   */
  eraseColor?: SelectionEraseColor;
}

export class CanvasRenderer {
  #canvas: HTMLCanvasElement;
  #ctx: CanvasRenderingContext2D;
  #bgCanvas: HTMLCanvasElement;
  #bgCtx: CanvasRenderingContext2D;
  #contentCanvas: HTMLCanvasElement;
  #contentCtx: CanvasRenderingContext2D;
  #contentLayers: readonly ContentLayer[];
  #onContentChanged = () => this.drawFrame();
  #bgPattern: CanvasPattern;
  #backgroundColor: string;
  #viewport: DefaultViewport;
  #canvasBuffer: CanvasBuffer;
  #gridLines: GridLines;
  #textureSource: HTMLCanvasElement | null = null;

  readonly floatingSelection: FloatingSelection = new FloatingSelection();
  readonly peerStrokes: PeerStrokes = new PeerStrokes();
  readonly peerFloatingSelections: PeerFloatingSelections;

  constructor(
    options: CanvasRendererOptions
  ) {
    const {
      viewport,
      canvasBuffer,
      bgSquareSize = 8,
      bgColors = {
        odd: "#999",
        even: "#666"
      },
      backgroundColor = "#555555",
      eraseColor = new SelectionEraseColor()
    } = options;

    this.#viewport = viewport;
    this.#canvasBuffer = canvasBuffer;
    this.#gridLines = options.gridLines;
    this.peerFloatingSelections = new PeerFloatingSelections(
      canvasBuffer,
      eraseColor
    );
    this.#backgroundColor = Color.fromBytes(backgroundColor).rgba();

    ({ canvas: this.#canvas, context: this.#ctx } = createCanvas2D(0, 0));
    ({ canvas: this.#bgCanvas, context: this.#bgCtx } = createCanvas2D(0, 0));
    ({ canvas: this.#contentCanvas, context: this.#contentCtx } = createCanvas2D(0, 0));
    this.#bgPattern = this.#createBgPattern(bgSquareSize, bgColors);

    this.#contentLayers = [
      this.peerFloatingSelections,
      this.floatingSelection,
      this.peerStrokes
    ];
    for (const layer of this.#contentLayers) {
      layer.on("changed", this.#onContentChanged);
    }
  }

  canvas(): HTMLCanvasElement {
    return this.#canvas;
  }

  get backgroundColor(): string {
    return this.#backgroundColor;
  }

  set backgroundColor(
    color: ByteColorInput
  ) {
    this.#backgroundColor = Color.fromBytes(color).rgba();
    this.drawFrame();
  }

  get textureSource(): HTMLCanvasElement | null {
    return this.#textureSource;
  }

  set textureSource(
    source: HTMLCanvasElement | null
  ) {
    this.#textureSource = source;
    this.drawFrame();
  }

  get cursor(): string {
    return this.#canvas.style.cursor;
  }

  set cursor(
    value: string
  ) {
    this.#canvas.style.cursor = value;
  }

  drawFrame(): void {
    if (
      this.#canvas.width === 0 ||
      this.#canvas.height === 0
    ) {
      return;
    }

    const { zoom, camera } = this.#viewport;
    const texPx = this.#canvasBuffer.size();
    const texPixelW = texPx.x * zoom.value;
    const texPixelH = texPx.y * zoom.value;

    this.#ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.#ctx.fillStyle = this.#backgroundColor;
    this.#ctx.fillRect(
      0,
      0,
      this.#canvas.width,
      this.#canvas.height
    );

    this.#ctx.save();
    this.#ctx.beginPath();
    this.#ctx.rect(
      camera.x,
      camera.y,
      texPixelW,
      texPixelH
    );
    this.#ctx.clip();
    this.#ctx.drawImage(this.#bgCanvas, 0, 0);

    this.#ctx.setTransform(
      zoom.value,
      0,
      0,
      zoom.value,
      camera.x,
      camera.y
    );
    if (this.#textureSource !== null) {
      this.#ctx.drawImage(
        this.#textureSource,
        0,
        0
      );
    }
    else if (this.#contentLayers.some((layer) => layer.isActive)) {
      this.#drawContent();
      this.#ctx.drawImage(
        this.#contentCanvas,
        0,
        0
      );
    }
    else {
      this.#ctx.drawImage(
        this.#canvasBuffer.canvas(),
        0,
        0
      );
    }

    this.#gridLines.draw(this.#ctx, texPx);
    this.#ctx.restore();
  }

  #drawContent(): void {
    const size = this.#canvasBuffer.size();
    if (
      this.#contentCanvas.width !== size.x ||
      this.#contentCanvas.height !== size.y
    ) {
      this.#contentCanvas.width = size.x;
      this.#contentCanvas.height = size.y;
      this.#contentCtx.imageSmoothingEnabled = false;
    }
    else {
      this.#contentCtx.clearRect(
        0,
        0,
        size.x,
        size.y
      );
    }

    this.#contentCtx.drawImage(
      this.#canvasBuffer.canvas(),
      0,
      0
    );
    for (const layer of this.#contentLayers) {
      layer.draw(this.#contentCtx);
    }
  }

  resize(
    width: number,
    height: number
  ): void {
    this.#canvas.width = Math.round(width);
    this.#canvas.height = Math.round(height);
    this.#ctx.imageSmoothingEnabled = false;

    this.#bgCanvas.width = this.#canvas.width;
    this.#bgCanvas.height = this.#canvas.height;
    this.#drawBgTransparency();
  }

  #drawBgTransparency(): void {
    this.#bgCtx.fillStyle = this.#bgPattern;
    this.#bgCtx.fillRect(
      0,
      0,
      this.#bgCanvas.width,
      this.#bgCanvas.height
    );
  }

  #createBgPattern(
    squareSize: number,
    colors: { odd: ByteColorInput; even: ByteColorInput; }
  ): CanvasPattern {
    const { canvas, context } = createCanvas2D(squareSize * 2, squareSize * 2);
    context.fillStyle = Color.fromBytes(colors.odd).rgba();
    context.fillRect(0, 0, squareSize, squareSize);
    context.fillRect(squareSize, squareSize, squareSize, squareSize);
    context.fillStyle = Color.fromBytes(colors.even).rgba();
    context.fillRect(squareSize, 0, squareSize, squareSize);
    context.fillRect(0, squareSize, squareSize, squareSize);

    const pattern = this.#bgCtx.createPattern(canvas, "repeat");
    if (pattern === null) {
      throw new Error("Unable to create the checkerboard pattern");
    }

    return pattern;
  }

  appendTo(
    parent: HTMLElement
  ): void {
    Object.assign(this.#canvas.style, {
      width: "100%",
      height: "100%",
      position: "absolute",
      top: "0",
      left: "0",
      zIndex: "0"
    });

    parent.style.position = "relative";
    parent.appendChild(this.#canvas);
  }

  reparentTo(
    parent: HTMLElement
  ): void {
    if (this.#canvas.parentElement) {
      this.#canvas.remove();
    }

    parent.appendChild(this.#canvas);
  }

  destroy(): void {
    for (const layer of this.#contentLayers) {
      layer.off("changed", this.#onContentChanged);
    }
    this.#canvas.remove();
  }
}
