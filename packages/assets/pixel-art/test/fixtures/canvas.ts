// Import Third-party Dependencies
import { Color } from "@jolly-pixel/color";

class MockImageData {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;

  constructor(
    width: number,
    height: number
  ) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  pixel(
    x: number,
    y: number
  ): Uint8ClampedArray {
    const offset = ((y * this.width) + x) * 4;

    return this.data.subarray(offset, offset + 4);
  }
}

export class MockCanvas2DContext {
  fillStyle: string | MockImageData = "#000000";
  globalCompositeOperation: GlobalCompositeOperation = "source-over";
  imageSmoothingEnabled = false;
  readonly canvas: HTMLCanvasElement;

  #surface = new MockImageData(0, 0);
  #compositeStack: GlobalCompositeOperation[] = [];

  constructor(
    canvas: HTMLCanvasElement
  ) {
    this.canvas = canvas;
  }

  get surface(): MockImageData {
    const { width, height } = this.canvas;
    if (width !== this.#surface.width || height !== this.#surface.height) {
      this.#surface = new MockImageData(width, height);
    }

    return this.#surface;
  }

  get pixels(): Uint8ClampedArray {
    return this.surface.data;
  }

  asRenderingContext(): CanvasRenderingContext2D {
    return this as unknown as CanvasRenderingContext2D;
  }

  setTransform(): void {
    return void 0;
  }

  beginPath(): void {
    return void 0;
  }

  rect(): void {
    return void 0;
  }

  clip(): void {
    return void 0;
  }

  save(): void {
    this.#compositeStack.push(this.globalCompositeOperation);
  }

  restore(): void {
    this.globalCompositeOperation = this.#compositeStack.pop() ?? this.globalCompositeOperation;
  }

  drawImage(
    image: HTMLCanvasElement,
    ...args: number[]
  ): void {
    const { surface } = mockContext(image);
    const [sx, sy, sw, sh] = args.length === 8 ? args : [0, 0, image.width, image.height];
    const [dx, dy, dw = sw, dh = sh] = args.length === 8 ? args.slice(4) : args;
    this.#eachPixel(Math.floor(dx), Math.floor(dy), dw, dh, (target, x, y) => this.#composite(
      target,
      surface.pixel(sx + Math.floor((x / dw) * sw), sy + Math.floor((y / dh) * sh))
    ));
  }

  clearRect(
    x: number,
    y: number,
    width: number,
    height: number
  ): void {
    this.#eachPixel(x, y, width, height, (target) => target.fill(0));
  }

  fillRect(
    x: number,
    y: number,
    width: number,
    height: number
  ): void {
    const fill = this.fillStyle;
    if (typeof fill === "string") {
      const { r, g, b, a } = Color.from(fill).toBytes();
      this.#eachPixel(x, y, width, height, (target) => target.set([r, g, b, a]));
    }
    else {
      this.#eachPixel(x, y, width, height, (target, dx, dy) => target.set(
        fill.pixel((x + dx) % fill.width, (y + dy) % fill.height)
      ));
    }
  }

  createPattern(
    image: HTMLCanvasElement
  ): MockImageData {
    return mockContext(image).getImageData(0, 0, image.width, image.height);
  }

  createImageData(
    width: number,
    height: number
  ): MockImageData {
    return new MockImageData(width, height);
  }

  getImageData(
    x: number,
    y: number,
    width: number,
    height: number
  ): MockImageData {
    const copy = new MockImageData(width, height);
    this.#eachPixel(x, y, width, height, (source, dx, dy) => copy.pixel(dx, dy).set(source));

    return copy;
  }

  putImageData(
    image: MockImageData,
    x: number,
    y: number
  ): void {
    this.#eachPixel(x, y, image.width, image.height, (target, dx, dy) => target.set(image.pixel(dx, dy)));
  }

  #eachPixel(
    x: number,
    y: number,
    width: number,
    height: number,
    visit: (pixel: Uint8ClampedArray, dx: number, dy: number) => void
  ): void {
    const { surface } = this;
    for (let dy = Math.max(0, -y); dy < Math.min(height, surface.height - y); dy++) {
      for (let dx = Math.max(0, -x); dx < Math.min(width, surface.width - x); dx++) {
        visit(surface.pixel(x + dx, y + dy), dx, dy);
      }
    }
  }

  #composite(
    target: Uint8ClampedArray,
    source: Uint8ClampedArray
  ): void {
    const targetAlpha = (target[3] / 255) * (1 - (source[3] / 255));
    const sourceAlpha = this.globalCompositeOperation === "destination-out" ? 0 : source[3] / 255;
    const alpha = sourceAlpha + targetAlpha;
    for (let channel = 0; channel < 3; channel++) {
      target[channel] = alpha === 0 ?
        0 :
        Math.round(((source[channel] * sourceAlpha) + (target[channel] * targetAlpha)) / alpha);
    }
    target[3] = Math.round(alpha * 255);
  }
}

export function installCanvasMock(
  doc: Document
): void {
  const createElement = doc.createElement.bind(doc);
  Object.assign(doc, {
    createElement(
      tagName: string,
      options?: ElementCreationOptions
    ) {
      const element = createElement(tagName, options);
      if (tagName.toLowerCase() === "canvas") {
        const context = new MockCanvas2DContext(element as HTMLCanvasElement);
        Object.assign(element, {
          getContext: (type: string) => (type === "2d" ? context : null)
        });
      }

      return element;
    }
  });
}

export function mockContext(
  canvas: HTMLCanvasElement
): MockCanvas2DContext {
  return canvas.getContext("2d") as unknown as MockCanvas2DContext;
}

export function readPixel(
  pixels: Uint8ClampedArray,
  pos: { x: number; y: number; },
  width: number
): number[] {
  const offset = ((pos.y * width) + pos.x) * 4;

  return [...pixels.subarray(offset, offset + 4)];
}
