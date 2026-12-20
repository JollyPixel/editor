// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import { KindPackage } from "#src/node.ts";
import {
  kindPackage,
  packageLoader
} from "../../helpers/kindPackages.ts";

// CONSTANTS
const kOptionsSchema = z.strictObject({
  size: z.optional(z.number()),
  grid: z.optional(z.strictObject({
    columns: z.optional(z.number())
  }))
});

describe("KindPackage options its schema no longer knows", () => {
  test("are dropped on load at any depth, and refused by withOptions", async() => {
    const received: object[] = [];
    const loaded = await KindPackage.load(
      "kind-a",
      {
        size: 8,
        legacy: true,
        grid: {
          columns: 4,
          pixels: 128
        }
      },
      packageLoader({
        "kind-a": {
          ASSET_KINDS: {
            ...kindPackage(["alpha"], received),
            optionsSchema: kOptionsSchema
          }
        }
      })
    );
    const recognized = {
      size: 8,
      grid: {
        columns: 4
      }
    };

    assert.deepEqual(loaded.options, recognized);
    assert.deepEqual(received, [recognized]);
    assert.throws(() => loaded.withOptions({ legacy: true }), TypeError);
  });

  test("still fail the load when a known option is invalid", async() => {
    await assert.rejects(
      KindPackage.load(
        "kind-a",
        {
          size: "8",
          legacy: true
        },
        packageLoader({
          "kind-a": {
            ASSET_KINDS: {
              ...kindPackage(["alpha"]),
              optionsSchema: kOptionsSchema
            }
          }
        })
      ),
      (error) => error instanceof TypeError && error.message.includes("/size")
    );
  });
});
