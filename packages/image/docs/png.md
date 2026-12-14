# PNG API

The root entry decodes supported PNG files to RGBA8 samples and encodes RGBA8
samples as PNG. It also reads and writes single-channel 8- or 16-bit samples,
such as heightmaps or masks. It does not require a DOM.

```ts
import {
  decodeGrayPng,
  decodePng,
  encodeGrayPng,
  encodePng,
  InvalidPngError,
  type DecodedImage,
  type DecodePngOptions,
  type EncodePngOptions,
  type GrayDepth,
  type GrayImage,
  type PngFilter
} from "@jolly-pixel/image";
```

## `DecodedImage`

```ts
interface DecodedImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}
```

`data` contains straight-alpha RGBA8 samples in row-major order, starting at
the top-left pixel. Its length is `width * height * 4`.

## `decodePng()`

```ts
function decodePng(
  data: Uint8Array,
  options?: DecodePngOptions
): Promise<DecodedImage>

interface DecodePngOptions {
  maxSide?: number;
}
```

`decodePng()` accepts non-interlaced, 8-bit PNG files with these color types:

- grayscale
- truecolor
- indexed color, including `tRNS` palette transparency
- grayscale with alpha
- truecolor with alpha

Grayscale and indexed samples are expanded to RGBA. Images without an alpha
channel receive alpha `255`. Color profiles are not applied, and chunk CRCs
are not checked.

`maxSide` bounds the width and height, checked before the image data is
decompressed, which protects against files that declare huge dimensions. It
defaults to no bound.

The promise rejects with `InvalidPngError` when the PNG signature or required
structure is invalid, when the image uses an unsupported bit depth, color
type, interlace method, or scanline filter, or when a side is past `maxSide`. Decompression failures come from
the runtime's `DecompressionStream` implementation.

## `encodePng()`

```ts
function encodePng(
  image: DecodedImage,
  options?: EncodePngOptions
): Promise<Uint8Array>

type PngFilter = "adaptive" | "none" | "sub" | "up" | "average" | "paeth";

interface EncodePngOptions {
  filter?: PngFilter;
}
```

`encodePng()` writes an 8-bit, non-interlaced, truecolor-with-alpha PNG. It
does not mutate `image.data`.

`filter` picks the scanline filter. The default, `"adaptive"`, tries the five
PNG filters on every row and keeps the one with the smallest sum of absolute
differences. Every other value uses that single filter on every row. Pixel art
with large flat areas and few colors often compresses smaller and faster with
`"none"`.

Width and height must be positive 32-bit integers. A mismatched data length or
invalid dimension rejects with `InvalidPngError`.

Compression is provided by the runtime's `CompressionStream` implementation,
so encoded bytes can differ between runtimes. Decoding the result preserves
the input dimensions and samples.

## `GrayImage`

```ts
type GrayDepth = 8 | 16;

interface GrayImage {
  readonly width: number;
  readonly height: number;
  readonly depth: GrayDepth;
  readonly samples: Uint16Array;
}
```

`samples` holds one value per pixel in row-major order, starting at the
top-left pixel. Its length is `width * height`. Values range from 0 to 255 at
depth 8 and from 0 to 65535 at depth 16.

## `decodeGrayPng()`

```ts
function decodeGrayPng(
  data: Uint8Array,
  options?: DecodePngOptions
): Promise<GrayImage>
```

`decodeGrayPng()` accepts non-interlaced, 8- or 16-bit PNG files in grayscale,
grayscale with alpha, truecolor or truecolor with alpha. The result keeps the
file's bit depth. Each sample is the first channel of its pixel: the gray
value, or the red value in a color file, so a gray image saved as color reads
back unchanged. Alpha is ignored. `maxSide` works as in `decodePng()`.

The promise rejects with `InvalidPngError` when the PNG signature or required
structure is invalid, for indexed-color files, for bit depths other than 8 or
16, for interlaced images or unknown scanline filters, and for a side past
`maxSide`. Decompression failures come from the runtime's
`DecompressionStream` implementation.

## `encodeGrayPng()`

```ts
function encodeGrayPng(
  image: GrayImage,
  options?: EncodePngOptions
): Promise<Uint8Array>
```

`encodeGrayPng()` writes a non-interlaced grayscale PNG at `image.depth`. It
does not mutate `image.samples`. `filter` works as in `encodePng()`.

A `samples` length other than `width * height`, an 8-bit sample above 255, a
depth other than 8 or 16, or an invalid dimension rejects with
`InvalidPngError`.

## `InvalidPngError`

Use `InvalidPngError` to distinguish rejected PNG input from other runtime
errors:

```ts
try {
  await decodePng(bytes);
}
catch (error) {
  if (error instanceof InvalidPngError) {
    console.error(error.message);
  }
}
```
