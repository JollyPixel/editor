// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  InvalidAssetFileError,
  JsonAssetFile
} from "#src/index.ts";
import { bytes, text } from "../../../helpers/bytes.ts";

class InvalidEntryError extends Error {}

// CONSTANTS
const kFile = new JsonAssetFile({
  kind: "sample",
  schema: z.object({
    names: z.optional(z.array(z.string()))
  }),
  expand: ({ names = [] }) => {
    return { names: [...names] };
  },
  compact: ({ names }: { names: string[]; }) => (names.length === 0 ? {} : { names }),
  isInvalid: (error) => error instanceof InvalidEntryError
});

describe("JsonAssetFile", () => {
  test("stores the compact form and expands it back", () => {
    const empty = kFile.encode({ names: [] });

    assert.equal(text(empty), "{}");
    assert.deepEqual(kFile.decode(empty), { names: [] });
    assert.deepEqual(kFile.decode(kFile.encode({ names: ["a"] })), { names: ["a"] });
  });

  test("refuses content that is not JSON or not a file", () => {
    assert.throws(() => kFile.decode(bytes("{")), InvalidAssetFileError);
    assert.throws(() => kFile.decode(bytes("{\"names\":3}")), InvalidAssetFileError);
  });

  test("reports only an invalid entry met while loading as an invalid file", () => {
    assert.throws(
      () => kFile.load(bytes("{}"), () => {
        throw new InvalidEntryError("node a is listed twice");
      }),
      { name: "InvalidAssetFileError", message: /node a is listed twice/ }
    );
    assert.throws(
      () => kFile.load(bytes("{}"), () => {
        throw new RangeError("bug");
      }),
      RangeError
    );
  });
});
