// Import Third-party Dependencies
import {
  expect,
  type Locator
} from "@playwright/test";
import {
  measureBox,
  type MouseButton
} from "@jolly-pixel/e2e";

// Import Internal Dependencies
import { canvasManager } from "./canvasManager.ts";
import type { PngFile } from "./files.ts";

// CONSTANTS
export const BLACK = "#000000ff";
export const CLEAR = "#00000000";
export const TEXTURE_SIZE = {
  x: 80,
  y: 80
};

export interface TexturePoint {
  x: number;
  y: number;
}

export interface PixelRect extends TexturePoint {
  width?: number;
  height?: number;
  color: string;
}

export interface DragOptions {
  button?: MouseButton;
  steps?: number;
}

export type ExpectedPixel = [x: number, y: number, color: string];

function toHex(
  bytes: Iterable<number>
): string {
  return `#${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export class TextureCanvas {
  readonly host: Locator;
  readonly stage: Locator;
  readonly #panel: Locator;

  constructor(
    panel: Locator
  ) {
    this.#panel = panel;
    this.host = panel.locator("[part~='canvas-host']");
    this.stage = panel.locator(".stage");
  }

  async screenPoint(
    point: TexturePoint
  ): Promise<TexturePoint> {
    const manager = await canvasManager(this.#panel);

    return manager.evaluate((canvas, target) => canvas.viewport.textureClientPosition(
      target,
      canvas.canvas().getBoundingClientRect()
    ), point);
  }

  async drag(
    points: TexturePoint[],
    options: DragOptions = {}
  ): Promise<void> {
    const {
      button = "left",
      steps = 4
    } = options;
    const { mouse } = this.#panel.page();
    const screenPoints = await Promise.all(
      points.map((point) => this.screenPoint(point))
    );

    await mouse.move(screenPoints[0].x, screenPoints[0].y);
    await mouse.down({ button });
    for (let i = 1; i < points.length; i++) {
      const distance = Math.max(
        Math.abs(points[i].x - points[i - 1].x),
        Math.abs(points[i].y - points[i - 1].y)
      );
      await mouse.move(screenPoints[i].x, screenPoints[i].y, {
        steps: Math.max(1, distance * steps)
      });
    }
    await mouse.up({ button });
  }

  async click(
    point: TexturePoint,
    button: MouseButton = "left"
  ): Promise<void> {
    await this.drag([point], { button });
  }

  async hover(
    point: TexturePoint
  ): Promise<void> {
    const screen = await this.screenPoint(point);
    await this.#panel.page().mouse.move(screen.x, screen.y);
  }

  async seed(
    ...rects: PixelRect[]
  ): Promise<void> {
    const manager = await canvasManager(this.#panel);
    await manager.evaluate((canvas, args) => {
      const source = document.createElement("canvas");
      source.width = args.size.x;
      source.height = args.size.y;
      const context = source.getContext("2d");
      if (context === null) {
        throw new Error("The seed canvas has no 2D context.");
      }
      for (const { x, y, width = 1, height = 1, color } of args.rects) {
        context.fillStyle = color;
        context.fillRect(x, y, width, height);
      }
      canvas.document.runLocalRestore(() => {
        canvas.texture = source;
      });
    }, {
      rects,
      size: TEXTURE_SIZE
    });
  }

  async expectPixels(
    ...expected: ExpectedPixel[]
  ): Promise<void> {
    const manager = await canvasManager(this.#panel);
    const points = expected.map(([x, y]) => {
      return { x, y };
    });

    await expect.poll(async() => {
      const pixels = await manager.evaluate(
        (canvas, targets) => canvas.document.buffer.samplePixels(targets),
        points
      );

      return pixels.map(({ r, g, b, a }, index) => [
        points[index].x,
        points[index].y,
        toHex([r, g, b, a])
      ]);
    }).toEqual(expected);
  }

  async renderedPixels(
    points: TexturePoint[]
  ): Promise<string[]> {
    const manager = await canvasManager(this.#panel);
    const pixels = await manager.evaluate((manager, targets) => {
      const canvas = manager.canvas();
      const bounds = canvas.getBoundingClientRect();
      const context = canvas.getContext("2d");
      if (context === null) {
        throw new Error("The pixel-art canvas has no 2D context.");
      }

      return targets.map((target) => {
        const client = manager.viewport.textureClientPosition(target, bounds);

        return Array.from(context.getImageData(
          Math.floor((client.x - bounds.left) * canvas.width / bounds.width),
          Math.floor((client.y - bounds.top) * canvas.height / bounds.height),
          1,
          1
        ).data);
      });
    }, points);

    return pixels.map(toHex);
  }

  async size(): Promise<TexturePoint> {
    const manager = await canvasManager(this.#panel);

    return manager.evaluate((canvas) => canvas.textureSize);
  }

  async dragFileOver(
    point: TexturePoint
  ): Promise<void> {
    const screen = await this.screenPoint(point);
    await this.stage.evaluate((stage, { x, y }) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([], "over.png", { type: "image/png" }));
      stage.dispatchEvent(new DragEvent("dragover", {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        dataTransfer
      }));
    }, screen);
  }

  async drop(
    point: TexturePoint,
    file: PngFile
  ): Promise<void> {
    const [screen, box] = await Promise.all([
      this.screenPoint(point),
      measureBox(this.stage)
    ]);
    await this.stage.drop({ files: file }, {
      position: {
        x: screen.x - box.x,
        y: screen.y - box.y
      }
    });
  }
}
