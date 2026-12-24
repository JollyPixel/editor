// Import Node.js Dependencies
import {
  afterEach,
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  decodeRaster,
  decodeRasterCanvas
} from "#src/raster/index.ts";
import {
  header,
  idat,
  png,
  FRAGILE_PIXELS
} from "../fixtures/png.ts";

// CONSTANTS
const kExact = {
  width: 2,
  height: 1,
  data: Uint8ClampedArray.from(FRAGILE_PIXELS)
};
const kFromBitmap = {
  ...kExact,
  data: Uint8ClampedArray.of(1, 2, 3, 4, 5, 6, 7, 8)
};
const kPngBlob = new Blob([png(header(2, 1, 6), idat([0, ...FRAGILE_PIXELS]))], { type: "image/png" });
const kOpaqueBlob = new Blob(["x"], { type: "image/x-unknown" });

type DecoderStep = "construct" | "decode" | "stride" | "copy";

function installImageDecoder(
  failingStep?: DecoderStep
): unknown[] {
  const calls: unknown[] = [];
  function run(
    step: DecoderStep,
    options?: unknown
  ): void {
    calls.push(options === undefined ? step : [step, options]);
    if (step === failingStep) {
      throw new Error(`${step} failed`);
    }
  }

  Object.assign(globalThis, {
    ImageDecoder: class {
      completed = Promise.resolve();

      constructor(
        { data, ...options }: ImageDecoderInit
      ) {
        assert.deepEqual(data, new TextEncoder().encode("x"));
        run("construct", options);
      }

      async decode() {
        run("decode");

        return {
          image: {
            codedWidth: 2,
            codedHeight: 1,
            allocationSize: () => (failingStep === "stride" ? 64 : 8),
            async copyTo(pixels: Uint8ClampedArray, options: unknown) {
              await Promise.resolve();
              run("copy", options);
              pixels.set(FRAGILE_PIXELS);
            },
            close: () => calls.push("close frame")
          }
        };
      }

      close() {
        calls.push("close decoder");
      }
    }
  });

  return calls;
}

function installBitmapDecoder() {
  const close = mock.fn();
  const createImageBitmap = mock.fn(async(..._args: unknown[]) => {
    return {
      ...kFromBitmap,
      close
    };
  });
  Object.assign(globalThis, { createImageBitmap });

  return {
    close,
    createImageBitmap
  };
}

function readCanvas(
  canvas: HTMLCanvasElement
) {
  const context = canvas.getContext("2d");
  assert.ok(context);
  assert.equal(context.imageSmoothingEnabled, false);

  return context.getImageData(0, 0, canvas.width, canvas.height);
}

afterEach(() => {
  mock.restoreAll();
  Reflect.deleteProperty(globalThis, "ImageDecoder");
  Reflect.deleteProperty(globalThis, "createImageBitmap");
});

describe("decodeRaster", () => {
  test("prefers WebCodecs even for PNG, copying the file's own samples before releasing them", async() => {
    const calls = installImageDecoder();

    assert.deepEqual(await decodeRaster(new Blob(["x"], { type: "image/png" })), kExact);
    assert.deepEqual(calls, [
      ["construct", { type: "image/png", colorSpaceConversion: "none", preferAnimation: false }],
      "decode",
      ["copy", { format: "RGBA", colorSpace: "srgb" }],
      "close frame",
      "close decoder"
    ]);
  });

  const fallbacks: [reason: string, step: DecoderStep, released: string[]][] = [
    ["the codec rejects the type", "construct", []],
    ["decoding throws", "decode", ["close decoder"]],
    ["the frame would need a padded stride", "stride", ["close frame", "close decoder"]],
    ["copying the frame fails", "copy", ["close frame", "close decoder"]]
  ];
  for (const [reason, step, released] of fallbacks) {
    test(`falls back to the canvas decoder when ${reason}`, async() => {
      const calls = installImageDecoder(step);
      installBitmapDecoder();

      assert.deepEqual(await decodeRaster(kOpaqueBlob), kFromBitmap);
      assert.deepEqual(calls.filter((call) => String(call).startsWith("close")), released);
    });
  }

  test("asks the canvas decoder not to alter the pixels of an unreadable PNG", async() => {
    const { close, createImageBitmap } = installBitmapDecoder();
    const blob = new Blob(["png"], { type: "image/png" });

    assert.deepEqual(await decodeRaster(blob), kFromBitmap);
    assert.deepEqual(createImageBitmap.mock.calls[0].arguments, [
      blob,
      { premultiplyAlpha: "none", colorSpaceConversion: "none" }
    ]);
    assert.equal(close.mock.callCount(), 1);
  });

  test("decodes PNG losslessly without WebCodecs, skipping the canvas", async() => {
    const { createImageBitmap } = installBitmapDecoder();

    assert.deepEqual(await decodeRaster(kPngBlob), kExact);
    assert.equal(createImageBitmap.mock.callCount(), 0);
  });
});

describe("decodeRasterCanvas", () => {
  test("puts exactly decoded samples, or else the bitmap, on a canvas of the image size", async() => {
    installBitmapDecoder();

    assert.deepEqual(readCanvas(await decodeRasterCanvas(kPngBlob)), kExact);
    assert.deepEqual(readCanvas(await decodeRasterCanvas(kOpaqueBlob)).data, kFromBitmap.data);
  });

  test("throws when no 2D context is available", async() => {
    mock.method(HTMLCanvasElement.prototype, "getContext", () => null);

    await assert.rejects(decodeRasterCanvas(kPngBlob), /Unable to acquire a 2D canvas context/);
  });
});
