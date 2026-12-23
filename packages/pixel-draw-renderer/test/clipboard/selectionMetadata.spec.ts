// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  decodeSelectionMetadata,
  encodeSelectionMetadata
} from "#src/clipboard/selectionMetadata.ts";
import type { SelectionSnapshot } from "#src/clipboard/types.ts";

// CONSTANTS
const kSnapshot: SelectionSnapshot = {
  rect: { x: -2, y: 4, width: 2, height: 1 },
  pixels: [
    { r: 1, g: 2, b: 3, a: 4 },
    { r: 5, g: 6, b: 7, a: 128 }
  ],
  mask: [true, false]
};
const kFullMask = { encoding: "full" };

function decode(
  payload: unknown
) {
  return decodeSelectionMetadata(
    typeof payload === "string" ? payload : JSON.stringify(payload),
    { width: 2, height: 1, pixels: kSnapshot.pixels }
  );
}

test("selection metadata round-trips full and bitset masks with their pixels", () => {
  for (const [mask, encoded] of [
    [[true, true], kFullMask],
    [[true, false], { encoding: "bitset", data: "AQ==" }]
  ] as const) {
    const metadata = encodeSelectionMetadata({
      ...kSnapshot,
      mask: [...mask]
    });

    assert.deepEqual(metadata, {
      version: 1,
      rect: kSnapshot.rect,
      mask: encoded,
      pixels: "AQIDBAUGB4A="
    });
    assert.deepEqual(decode(metadata), { mask, pixels: kSnapshot.pixels });
  }
});

test("decodeSelectionMetadata drops a missing or mismatched pixel channel", () => {
  for (const pixels of [undefined, 12, "AAAA", "A"]) {
    assert.deepEqual(
      decode({
        version: 1,
        rect: kSnapshot.rect,
        mask: kFullMask,
        pixels
      }),
      { mask: [true, true], pixels: null },
      String(pixels)
    );
  }
});

test("decodeSelectionMetadata rejects malformed or mismatched payloads", () => {
  const valid = {
    version: 1,
    rect: kSnapshot.rect,
    mask: kFullMask
  };

  for (const payload of [
    "not-json",
    { ...valid, version: 2 },
    { ...valid, rect: { ...kSnapshot.rect, width: 3 } },
    { ...valid, rect: { ...kSnapshot.rect, height: 2 } },
    { ...valid, mask: { encoding: "bitset", data: "" } },
    { ...valid, mask: { encoding: "bitset", data: "@@==" } }
  ]) {
    assert.equal(decode(payload), null, JSON.stringify(payload));
  }
});
