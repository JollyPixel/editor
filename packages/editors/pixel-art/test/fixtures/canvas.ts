// Import Third-party Dependencies
import {
  Brush,
  PixelDocument,
  TextureGrid,
  UVMap,
  type Mode,
  type PixelArtCanvas,
  type Vec2
} from "@jolly-pixel/pixel-draw.renderer";

// CONSTANTS
const kTransparent = {
  r: 0,
  g: 0,
  b: 0,
  a: 0
};

export class FakeCanvas {
  readonly document: PixelDocument;
  readonly uv: UVMap;
  readonly brush = new Brush({
    color: "#111111",
    secondaryColor: "#eeeeee",
    size: 1
  });

  readonly tools = {
    brush: { pickArmed: false },
    fill: { global: false, uvClip: false },
    select: { shape: false }
  };

  readonly element = document.createElement("canvas");
  mode: Mode = "paint";
  pixelsLocked = false;

  constructor(
    size: Vec2 = { x: 2, y: 1 }
  ) {
    this.document = new PixelDocument({
      size,
      defaultColor: kTransparent
    });
    this.uv = this.document.uv;
  }

  canvas(): HTMLCanvasElement {
    return this.element;
  }

  asCanvas(): PixelArtCanvas {
    return this as unknown as PixelArtCanvas;
  }
}

export function createViewCanvas(
  gridSize?: number
) {
  return {
    uv: new UVMap({
      getCanvasSize: () => {
        return { x: 64, y: 64 };
      }
    }),
    grid: new TextureGrid({ size: gridSize })
  };
}
