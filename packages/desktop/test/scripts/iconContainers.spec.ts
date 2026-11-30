// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  packIcns,
  packIco
} from "../../scripts/iconContainers.ts";

// CONSTANTS
const kSmall = {
  size: 16,
  png: Buffer.from("small")
};
const kLarge = {
  size: 256,
  png: Buffer.from("large png")
};

describe("packIco", () => {
  it("lists each image in the directory and stores it at its offset", () => {
    const ico = packIco([kSmall, kLarge]);

    assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 2]);
    const images = [0, 1].map((index) => {
      const entry = 6 + (16 * index);
      const length = ico.readUInt32LE(entry + 8);
      const offset = ico.readUInt32LE(entry + 12);

      return {
        width: ico.readUInt8(entry),
        height: ico.readUInt8(entry + 1),
        bitCount: ico.readUInt16LE(entry + 6),
        png: ico.subarray(offset, offset + length).toString()
      };
    });
    assert.deepEqual(images, [
      {
        width: 16,
        height: 16,
        bitCount: 32,
        png: "small"
      },
      {
        width: 0,
        height: 0,
        bitCount: 32,
        png: "large png"
      }
    ]);
    assert.equal(ico.length, 6 + 32 + 5 + 9);
  });

  it("rejects an image wider than 256 pixels", () => {
    assert.throws(() => packIco([{
      size: 512,
      png: Buffer.from("png")
    }]), RangeError);
  });
});

describe("packIcns", () => {
  it("chains typed chunks whose lengths cover the whole file", () => {
    const icns = packIcns([kSmall, kLarge]);

    assert.equal(icns.toString("ascii", 0, 4), "icns");
    assert.equal(icns.readUInt32BE(4), icns.length);
    const chunks: Array<[string, string]> = [];
    for (let offset = 8; offset < icns.length; offset += icns.readUInt32BE(offset + 4)) {
      const length = icns.readUInt32BE(offset + 4);
      chunks.push([
        icns.toString("ascii", offset, offset + 4),
        icns.subarray(offset + 8, offset + length).toString()
      ]);
    }
    assert.deepEqual(chunks, [
      ["icp4", "small"],
      ["ic08", "large png"]
    ]);
  });

  it("rejects a size with no ICNS type", () => {
    assert.throws(() => packIcns([{
      size: 48,
      png: Buffer.from("png")
    }]), RangeError);
  });
});
