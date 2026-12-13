// Import Node.js Dependencies
import { parseArgs } from "node:util";

// Import Internal Dependencies
import { BenchBrowser } from "../studio/BenchBrowser.ts";
import { BenchEditors } from "../studio/BenchEditors.ts";
import {
  DEFAULT_SETTLE_MS,
  MODE_FLAG,
  STORAGE_FLAG
} from "../common/flags.ts";
import { readProbe } from "../studio/pageProbe.ts";
import { STUDIO_URL } from "../studio/StudioPage.ts";

// CONSTANTS
const kPaintKey = "__libraryPaint";
const kWaveGapMs = 100;
const kLibraryHost = "block-library-viewport";

interface PaintCall {
  t: number;
  host: string;
  width: number;
  drawn?: number;
  cached?: boolean;
}

interface Readback {
  t: number;
  ms: number;
}

interface Step extends Readback {
  label: string;
}

interface PaintRecord {
  puts: PaintCall[];
  readbacks: Readback[];
  steps: Step[];
  copies: number[];
  frames: number[];
  contexts: PaintCall[];
}

const { values: args } = parseArgs({
  options: {
    mode: { type: "string", default: "offline" },
    warm: { type: "boolean", default: false },
    rounds: { type: "string", default: "3" },
    settle: { type: "string", default: String(DEFAULT_SETTLE_MS) },
    storage: { type: "string", default: "{}" },
    base: { type: "string", default: STUDIO_URL }
  }
});

const mode = MODE_FLAG.parse(args.mode);
const [editor] = (await BenchEditors.read()).select(["voxel-map"]);

for (let round = 0; round < Number(args.rounds); round++) {
  const bench = await BenchBrowser.launch();
  try {
    const studio = await bench.newStudioPage({
      base: args.base,
      mode,
      storage: STORAGE_FLAG.parse(args.storage),
      probe: true
    });
    await studio.page.context().addInitScript(installPaintProbe, kPaintKey);
    await studio.open();
    await studio.waitUntilOpenable(editor);
    if (args.warm) {
      await studio.openEditor(editor);
      await studio.page.waitForTimeout(Number(args.settle));
      await studio.reopenWithoutTabs();
      await studio.waitUntilOpenable(editor);
    }

    const frame = await studio.openEditor(editor);
    await studio.page.waitForTimeout(Number(args.settle));
    const shell = await studio.page.evaluate(readProbe);
    const probe = await frame.evaluate(readProbe);
    const paint = await frame.evaluate((key) => {
      const record = Reflect.get(window, key) as PaintRecord;
      record.contexts = (Reflect.get(window, `${key}Contexts`) as () => PaintCall[])();

      return record;
    }, kPaintKey);
    const click = shell.clicks.at(-1);
    if (click === undefined) {
      throw new Error("libraryPaint: no click was recorded.");
    }
    const ready = probe.states.find(({ state }) => state === "ready")?.t ?? Number.NaN;
    report(round, click, ready, paint);
  }
  finally {
    await bench.close();
  }
}

function report(
  round: number,
  click: number,
  ready: number,
  paint: PaintRecord
): void {
  function since(
    time: number
  ): number {
    return Math.round(time - click);
  }
  const library = paint.puts.filter(({ host }) => host === kLibraryHost);
  const canvases = paint.contexts.filter(({ host }) => host === kLibraryHost);
  const waves: PaintCall[][] = [];
  for (const put of library) {
    const wave = waves.at(-1);
    const previous = wave?.at(-1);
    if (wave === undefined || previous === undefined || put.t - previous.t > kWaveGapMs) {
      waves.push([put]);
    }
    else {
      wave.push(put);
    }
  }
  const latencies = paint.readbacks.map(({ ms }) => ms).sort((left, right) => left - right);
  const starts = paint.readbacks.map(({ t }) => since(t)).sort((left, right) => left - right);
  const copyFrames = new Map<number, number>();
  for (const copy of paint.copies) {
    const frame = paint.frames.findLast((time) => time <= copy) ?? 0;
    copyFrames.set(frame, (copyFrames.get(frame) ?? 0) + 1);
  }

  console.log(
    `round ${round}: ready ${since(ready)} ms,`,
    `library puts ${library.length} in ${waves.length} waves:`,
    waves.map((wave) => `${since(wave[0].t)}-${since(wave[wave.length - 1].t)} (${wave.length})`).join(", ")
  );
  console.log(`  puts (ms:drawn px) ${library.map(
    ({ t, drawn, cached }) => `${since(t)}:${cached === true ? "cached" : drawn}`
  ).join(" ")}`);
  console.log(`  canvas created at ${canvases.map(({ t }) => since(t)).join(", ")} ms`);
  console.log(
    `  copies by frame ${[...copyFrames].map(([frame, count]) => `${since(frame)}:${count}`).join(" ")}`
  );
  console.log(
    `  readbacks ${latencies.length}, median ${latencies[latencies.length >> 1]?.toFixed(1)} ms,`,
    `max ${latencies.at(-1)?.toFixed(1)} ms, started ${starts.at(0)} to ${starts.at(-1)} ms`
  );
  const steps = paint.steps.filter(({ t }) => t >= click);
  console.log(`  cache steps (label start+ms) ${steps.map(
    ({ label, t, ms }) => `${label} ${since(t)}+${Math.round(ms)}`
  ).join(", ")}`);
}

function installPaintProbe(
  key: string
): void {
  const record: PaintRecord = {
    puts: [],
    readbacks: [],
    steps: [],
    copies: [],
    frames: [],
    contexts: []
  };
  const created: { t: number; canvas: HTMLCanvasElement; }[] = [];
  Reflect.set(window, `${key}Contexts`, () => created.map(({ t, canvas }) => {
    const root = canvas.getRootNode();

    return {
      t,
      host: root instanceof ShadowRoot ? root.host.localName : "document",
      width: canvas.width
    };
  }));
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function contextProbe(
    this: HTMLCanvasElement,
    ...parameters: unknown[]
  ): unknown {
    if (parameters[0] === "2d" && !created.some(({ canvas }) => canvas === this)) {
      created.push({ t: performance.timeOrigin + performance.now(), canvas: this });
    }

    return Reflect.apply(getContext, this, parameters);
  } as typeof getContext;
  requestAnimationFrame(function onFrame(time: number): void {
    record.frames.push(performance.timeOrigin + time);
    requestAnimationFrame(onFrame);
  });
  Reflect.set(window, key, record);

  const putImageData = CanvasRenderingContext2D.prototype.putImageData;
  CanvasRenderingContext2D.prototype.putImageData = function putProbe(
    this: CanvasRenderingContext2D,
    ...parameters: Parameters<typeof putImageData>
  ): void {
    const root = this.canvas.getRootNode();
    const { data } = parameters[0];
    let drawn = 0;
    for (let index = 3; index < data.length; index += 4) {
      drawn += data[index] > 0 ? 1 : 0;
    }
    record.puts.push({
      t: performance.timeOrigin + performance.now(),
      host: root instanceof ShadowRoot ? root.host.localName : "document",
      width: parameters[0].width,
      drawn
    });
    Reflect.apply(putImageData, this, parameters);
  } as typeof putImageData;

  function timeAsync<TArgs extends unknown[], TResult>(
    label: string,
    call: (...args: TArgs) => Promise<TResult>
  ): (...args: TArgs) => Promise<TResult> {
    return async function timed(this: unknown, ...args: TArgs): Promise<TResult> {
      const start = performance.now();
      try {
        return await Reflect.apply(call, this, args);
      }
      finally {
        record.steps.push({
          label,
          t: performance.timeOrigin + start,
          ms: performance.now() - start
        });
      }
    };
  }
  SubtleCrypto.prototype.digest = timeAsync("digest", SubtleCrypto.prototype.digest);
  window.createImageBitmap = timeAsync("decode", window.createImageBitmap) as typeof createImageBitmap;
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function openProbe(
    this: IDBFactory,
    ...parameters: Parameters<typeof open>
  ): IDBOpenDBRequest {
    const start = performance.now();
    const request = Reflect.apply(open, this, parameters);
    request.addEventListener("success", () => {
      record.steps.push({
        label: `open ${parameters[0]}`,
        t: performance.timeOrigin + start,
        ms: performance.now() - start
      });
    });

    return request;
  } as typeof open;

  const drawImage = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function drawProbe(
    this: CanvasRenderingContext2D,
    ...parameters: unknown[]
  ): void {
    const root = this.canvas.getRootNode();
    const [image] = parameters;
    if (image instanceof ImageBitmap) {
      record.puts.push({
        t: performance.timeOrigin + performance.now(),
        host: root instanceof ShadowRoot ? root.host.localName : "document",
        width: image.width,
        cached: true
      });
    }
    Reflect.apply(drawImage, this, parameters);
  } as typeof drawImage;

  if (typeof GPUBuffer === "undefined") {
    return;
  }
  const copyTextureToBuffer = GPUCommandEncoder.prototype.copyTextureToBuffer;
  GPUCommandEncoder.prototype.copyTextureToBuffer = function copyProbe(
    this: GPUCommandEncoder,
    ...parameters: Parameters<typeof copyTextureToBuffer>
  ): undefined {
    record.copies.push(performance.timeOrigin + performance.now());
    Reflect.apply(copyTextureToBuffer, this, parameters);

    return undefined;
  } as typeof copyTextureToBuffer;

  const mapAsync = GPUBuffer.prototype.mapAsync;
  GPUBuffer.prototype.mapAsync = async function mapProbe(
    this: GPUBuffer,
    ...parameters: Parameters<typeof mapAsync>
  ): Promise<undefined> {
    const start = performance.now();
    try {
      await Reflect.apply(mapAsync, this, parameters);

      return undefined;
    }
    finally {
      record.readbacks.push({
        t: performance.timeOrigin + start,
        ms: performance.now() - start
      });
    }
  } as typeof mapAsync;
}
