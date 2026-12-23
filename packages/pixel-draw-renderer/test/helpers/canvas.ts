// Import Internal Dependencies
import {
  PixelArtCanvas,
  type PixelArtCanvasOptions
} from "#src/PixelArtCanvas.ts";
import type { PixelCommand } from "#src/sync/PixelCommand.ts";
import type { RGBA8 } from "#src/types.ts";
import {
  canvasPixels,
  readPixel
} from "../fixtures/canvas.ts";
import { rgba } from "./colors.ts";
import {
  findOverlay,
  makeContainer
} from "./dom.ts";
import { LocalHistory } from "./history/LocalHistory.ts";

export type Texel = [x: number, y: number];

export function createCanvas(
  options: PixelArtCanvasOptions = {},
  containerSize?: number
) {
  const container = makeContainer(containerSize);
  const manager = new PixelArtCanvas(container, {
    history: new LocalHistory(),
    zoom: { default: 16, smoothing: 0 },
    ...options,
    texture: { maxSize: 32, size: { x: 8, y: 8 }, ...options.texture },
    brush: { size: 1, ...options.brush }
  });
  const canvas = manager.canvas();
  const commands: PixelCommand[] = [];
  manager.document.on("command", (command) => commands.push(command));
  let button = 0;
  let buttons = 0;

  function send(
    type: string,
    [x, y]: Texel,
    init: MouseEventInit = {}
  ): void {
    const point = manager.viewport.toScreen({ x: x + 0.5, y: y + 0.5 });
    canvas.dispatchEvent(new MouseEvent(type, {
      button,
      buttons,
      clientX: point.x,
      clientY: point.y,
      bubbles: true,
      ...init
    }));
  }

  function press(
    at: Texel,
    pressed = 0,
    init?: MouseEventInit
  ): void {
    button = pressed;
    buttons = pressed === 0 ? 1 : 2;
    send("mousedown", at, init);
  }

  function move(
    ...points: Texel[]
  ): void {
    for (const point of points) {
      send("mousemove", point);
    }
  }

  function release(): void {
    buttons = 0;
    canvas.dispatchEvent(new MouseEvent("mouseup", { button, bubbles: true }));
  }

  return {
    manager,
    canvas,
    overlay: findOverlay(container),
    container,
    commands,
    press,
    move,
    release,
    drag(
      from: Texel,
      ...points: Texel[]
    ): void {
      press(from);
      move(...points);
      release();
    },
    paint(
      color: RGBA8,
      ...points: Texel[]
    ): void {
      manager.document.paintPixels(points.map(([x, y]) => {
        return { x, y };
      }), color);
    },
    cells(
      color: RGBA8
    ): string {
      const { x: width, y: height } = manager.textureSize;
      const wanted = rgba(color).join();

      return Array.from({ length: width * height }, (_, index) => [index % width, Math.floor(index / width)])
        .filter(([x, y]) => manager.document.buffer.samplePixel(x, y).join() === wanted)
        .join(" ");
    },
    shown(
      [x, y]: Texel
    ): number[] {
      const point = manager.viewport.toScreen({ x: x + 0.5, y: y + 0.5 });

      return readPixel(
        canvasPixels(canvas),
        { x: Math.floor(point.x), y: Math.floor(point.y) },
        canvas.width
      );
    }
  };
}

export type TestCanvas = ReturnType<typeof createCanvas>;

export function readCells(
  command: PixelCommand | undefined
): string {
  const metadata = command?.metadata;

  return metadata && "positions" in metadata ?
    metadata.positions.map(({ x, y }) => `${x},${y}`).join(" ") :
    "";
}
