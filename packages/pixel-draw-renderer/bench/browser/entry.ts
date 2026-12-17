// Import Internal Dependencies
import { CanvasBuffer } from "../../src/buffer/CanvasBuffer.ts";
import { CanvasRenderer } from "../../src/rendering/CanvasRenderer.ts";
import { TextureGrid } from "../../src/grid/TextureGrid.ts";
import { GridLines } from "../../src/grid/GridLines.ts";
import { Viewport } from "../../src/rendering/Viewport.ts";
import type {
  RGBA8,
  Vec2
} from "../../src/types.ts";

// CONSTANTS
const kBlack: RGBA8 = { r: 0, g: 0, b: 0, a: 255 };
const kBlue: RGBA8 = { r: 0, g: 0, b: 255, a: 255 };
const kRed: RGBA8 = { r: 255, g: 0, b: 0, a: 255 };

export interface BrowserBenchmarkResult {
  task: string;
  "p50 (ms)": number;
  "p99 (ms)": number;
  samples: number;
}

export interface BrowserBenchmarkReport {
  runtime: {
    userAgent: string;
  };
  results: BrowserBenchmarkResult[];
}

function percentile(
  sorted: number[],
  fraction: number
): number {
  const index = Math.floor((sorted.length - 1) * fraction);

  return sorted[index];
}

function measure(
  task: string,
  fn: () => void,
  samples = 100,
  operationsPerSample = 1
): BrowserBenchmarkResult {
  for (let i = 0; i < 20; i++) {
    for (let operation = 0; operation < operationsPerSample; operation++) {
      fn();
    }
  }

  const timings: number[] = [];
  for (let i = 0; i < samples; i++) {
    const start = performance.now();
    for (let operation = 0; operation < operationsPerSample; operation++) {
      fn();
    }
    timings[i] = (performance.now() - start) / operationsPerSample;
  }

  return summarize(task, timings);
}

async function measureFrames(
  task: string,
  fn: () => void,
  samples = 100
): Promise<BrowserBenchmarkResult> {
  const timings: number[] = [];
  for (let i = -20; i < samples; i++) {
    await new Promise(requestAnimationFrame);
    const start = performance.now();
    fn();
    if (i >= 0) {
      timings.push(performance.now() - start);
    }
  }

  return summarize(task, timings);
}

function summarize(
  task: string,
  timings: number[]
): BrowserBenchmarkResult {
  const sorted = timings.toSorted((a, b) => a - b);

  return {
    task,
    "p50 (ms)": Number(percentile(sorted, 0.5).toFixed(4)),
    "p99 (ms)": Number(percentile(sorted, 0.99).toFixed(4)),
    samples: sorted.length
  };
}

function rectanglePositions(
  width: number,
  height: number
): Vec2[] {
  const positions: Vec2[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      positions.push({ x, y });
    }
  }

  return positions;
}

function createRenderer(
  buffer: CanvasBuffer
): CanvasRenderer {
  const viewport = new Viewport({
    textureSize: buffer.size(),
    zoom: 2
  });
  viewport.updateCanvasSize(1024, 768);
  viewport.centerTexture();
  const renderer = new CanvasRenderer({
    viewport,
    canvasBuffer: buffer,
    gridLines: new GridLines({
      grid: new TextureGrid(),
      viewport
    })
  });
  renderer.resize(1024, 768);

  return renderer;
}

async function runBenchmarks(): Promise<BrowserBenchmarkReport> {
  const size = { x: 256, y: 256 };
  const buffer = new CanvasBuffer({ size, maxSize: 256 });
  const largeBuffer = new CanvasBuffer({
    size: { x: 2048, y: 2048 },
    maxSize: 2048
  });
  const compactStroke = rectanglePositions(8, 8);
  const diagonalStroke = Array.from(
    { length: 256 },
    (_, value) => {
      return { x: value, y: value };
    }
  );
  const variedPositions = rectanglePositions(64, 64);
  const colorGroups = [kBlack, kBlue, kRed, { ...kBlack, a: 0 }].map(
    (color, groupIndex) => {
      return {
        color,
        positions: variedPositions.filter(
          (_, index) => index % 4 === groupIndex
        )
      };
    }
  );
  const renderer = createRenderer(buffer);
  const largeRenderer = createRenderer(largeBuffer);
  document.body.append(largeRenderer.canvas());
  const resizedRenderer = createRenderer(buffer);
  const rendererContext = renderer.canvas().getContext("2d");
  if (rendererContext === null) {
    throw new Error("pixel-draw bench: the renderer canvas has no 2D context.");
  }

  let alternate = false;
  const results = [
    await measureFrames(
      "8x (drawPixels + drawFrame) per frame / 2048x2048 texture",
      () => {
        for (let edit = 0; edit < 8; edit++) {
          alternate = !alternate;
          largeBuffer.drawPixels(compactStroke, alternate ? kBlack : kBlue);
          largeRenderer.drawFrame();
        }
      }
    ),
    measure(
      "CanvasBuffer.drawPixels / compact 8x8",
      () => {
        alternate = !alternate;
        buffer.drawPixels(compactStroke, alternate ? kBlack : kBlue);
      },
      100,
      100
    ),
    measure(
      "CanvasBuffer.drawPixels / sparse 256px diagonal",
      () => {
        alternate = !alternate;
        buffer.drawPixels(diagonalStroke, alternate ? kBlack : kBlue);
      },
      100,
      20
    ),
    measure(
      "CanvasBuffer.drawColorGroups / 4096px, 4 colors",
      () => buffer.drawColorGroups(colorGroups),
      100,
      20
    ),
    measure(
      "CanvasRenderer.drawFrame / 1024x768 viewport",
      () => renderer.drawFrame(),
      100,
      100
    ),
    measure(
      "CanvasRenderer.drawFrame + readback / 1024x768 viewport",
      () => {
        renderer.drawFrame();
        rendererContext.getImageData(0, 0, 1, 1);
      },
      100,
      20
    ),
    measure(
      "CanvasRenderer.resize / 1920x1080",
      () => resizedRenderer.resize(1920, 1080)
    )
  ];

  return {
    runtime: { userAgent: navigator.userAgent },
    results
  };
}

declare global {
  interface Window {
    runPixelDrawBenchmarks: () => Promise<BrowserBenchmarkReport>;
  }
}

window.runPixelDrawBenchmarks = runBenchmarks;
