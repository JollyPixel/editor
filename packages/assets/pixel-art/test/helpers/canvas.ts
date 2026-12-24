// Import Third-party Dependencies
import {
  PixelArtCanvas,
  type PixelArtCanvasOptions
} from "@jolly-pixel/pixel-draw.renderer";

export interface CreatedPixelArtCanvas {
  manager: PixelArtCanvas;
  canvas: HTMLCanvasElement;
  children: HTMLCanvasElement[];
}

export function asCanvas(
  host: object
): PixelArtCanvas {
  return host as unknown as PixelArtCanvas;
}

export function createPixelArtCanvas(
  options: PixelArtCanvasOptions = {}
): CreatedPixelArtCanvas {
  const children: HTMLCanvasElement[] = [];
  const container = Object.assign(document.createElement("div"), {
    style: {},
    getBoundingClientRect: () => new window.DOMRect(0, 0, 200, 200),
    appendChild: (child: HTMLCanvasElement) => {
      children.push(child);

      return child;
    }
  });
  const manager = new PixelArtCanvas(container as unknown as HTMLDivElement, {
    texture: {
      maxSize: 32,
      size: { x: 8, y: 8 }
    },
    ...options
  });

  return {
    manager,
    canvas: children[0],
    children
  };
}

export function mouseEvent(
  type: string,
  clientX: number,
  clientY: number
): MouseEvent {
  return new MouseEvent(type, {
    button: 0,
    buttons: 1,
    clientX,
    clientY,
    bubbles: true
  });
}

export function drag(
  canvas: HTMLCanvasElement,
  from: [number, number],
  to: [number, number] = from
): void {
  canvas.dispatchEvent(mouseEvent("mousedown", ...from));
  canvas.dispatchEvent(mouseEvent("mousemove", ...to));
  canvas.dispatchEvent(mouseEvent("mouseup", ...to));
}
