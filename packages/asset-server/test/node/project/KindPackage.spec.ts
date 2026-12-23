// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import type { AssetKindPackage } from "#src/index.ts";
import { KindPackage } from "#src/node.ts";
import {
  kindDescriptor,
  kindPackage,
  loadedKind,
  packageLoader
} from "../../helpers/kindPackages.ts";
import { tileHandler } from "../../helpers/kinds.ts";

// CONSTANTS
const kOptionsSchema = z.strictObject({
  size: z.optional(z.number()),
  grid: z.optional(z.strictObject({
    columns: z.optional(z.number())
  }))
});

function load(
  overrides: Partial<Record<keyof AssetKindPackage, unknown>> = {},
  options: Record<string, unknown> = {}
): Promise<KindPackage> {
  return KindPackage.load("kind-a", options, packageLoader({
    "kind-a": {
      ASSET_KINDS: { ...kindPackage(["alpha"]), ...overrides }
    }
  }));
}

describe("KindPackage", () => {
  test("builds the handlers of ASSET_KINDS with its options", async() => {
    const received: object[] = [];
    const options = { size: 8 };
    const loaded = await load(kindPackage(["alpha", "beta"], received), options);

    assert.strictEqual(loaded.name, "kind-a");
    assert.deepEqual(received, [{ size: 8 }]);
    options.size = 9;
    assert.deepEqual(loaded.options, { size: 8 });
    assert.deepEqual(loaded.handlers.map(({ kind }) => kind), ["alpha", "beta"]);
    assert.deepEqual(loaded.descriptors, [loadedKind("alpha"), loadedKind("beta")]);
  });

  test("describes what the handlers accept beside the package's descriptor", async() => {
    const kinds = kindPackage(["alpha", "tiles"]);
    const [alpha] = kinds.handlers();
    const loaded = await load({
      descriptors: [
        { ...kindDescriptor("alpha"), creatable: false },
        kindDescriptor("tiles")
      ],
      handlers: () => [
        {
          ...alpha,
          maxContentBytes: 2048,
          conversions: {
            ".png": async(content: Uint8Array) => {
              return { content };
            }
          },
          companions: [{ kind: "tiles", link: () => undefined }],
          preview: () => Promise.resolve(null)
        },
        tileHandler()
      ]
    });

    assert.deepEqual(loaded.descriptors, [
      {
        ...loadedKind("alpha", [".png"]),
        creatable: false,
        companions: ["tiles"],
        maxContentBytes: 2048,
        preview: "server"
      },
      {
        ...loadedKind("tiles"),
        parts: [".tile"]
      }
    ]);
  });
});

describe("KindPackage — refused packages", () => {
  test("names a package that cannot be loaded", async() => {
    await assert.rejects(KindPackage.load("missing-kind", {}, packageLoader({})), {
      name: "TypeError",
      message: "Cannot load the kind package \"missing-kind\"."
    });
  });

  test("names a package without an ASSET_KINDS export", async() => {
    const kinds = kindPackage(["alpha"]);
    const exports = [
      null,
      { kinds },
      { ASSET_KINDS: { descriptors: [] } },
      { ASSET_KINDS: { ...kinds, optionsSchema: undefined } },
      { ASSET_KINDS: { ...kinds, optionsSchema: { type: "object" } } }
    ];
    for (const value of exports) {
      await assert.rejects(KindPackage.load("kind-a", {}, packageLoader({ "kind-a": value })), {
        name: "TypeError",
        message: "\"kind-a\" does not export \"ASSET_KINDS\"."
      });
    }
  });

  test("refuses descriptors that are invalid or name a kind without a handler", async() => {
    await assert.rejects(load({ descriptors: [{ kind: "alpha" }] }), {
      name: "TypeError",
      message: "\"kind-a\" exports invalid \"ASSET_KINDS\" descriptors."
    });
    await assert.rejects(load({ descriptors: [kindDescriptor("beta")] }), {
      name: "TypeError",
      message: "\"kind-a\" describes the asset kind \"beta\" without handling it."
    });
  });
});

describe("KindPackage — options", () => {
  test("drops unknown options on load at any depth, but refuses invalid ones", async() => {
    const received: object[] = [];
    const kinds = {
      ...kindPackage(["alpha"], received),
      optionsSchema: kOptionsSchema
    };
    const recognized = { size: 8, grid: { columns: 4 } };

    const loaded = await load(kinds, {
      size: 8,
      legacy: true,
      grid: { columns: 4, pixels: 128 }
    });
    assert.deepEqual(loaded.options, recognized);

    await assert.rejects(
      load(kinds, { size: "8", legacy: true }),
      (error) => error instanceof TypeError &&
        error.message.startsWith("\"kind-a\" received invalid options:") &&
        error.message.includes("/size")
    );
    assert.deepEqual(received, [recognized]);
  });

  test("withOptions rebuilds the handlers after checking the new options", async() => {
    const received: object[] = [];
    const loaded = await load(
      { ...kindPackage(["alpha"], received), optionsSchema: kOptionsSchema },
      { size: 8 }
    );

    assert.deepEqual(loaded.withOptions({ size: 16 }).options, { size: 16 });
    assert.deepEqual(received, [{ size: 8 }, { size: 16 }]);
    for (const refused of [{ size: "16" }, { legacy: true }]) {
      assert.throws(() => loaded.withOptions(refused), TypeError);
    }
    assert.deepEqual(loaded.options, { size: 8 });
  });

  test("withOptions refuses options that change the handled asset kinds", async() => {
    const loaded = await load({
      handlers: ({ beta }: { beta?: boolean; }) => (
        kindPackage(beta ? ["alpha", "beta"] : ["alpha"]).handlers()
      )
    });

    assert.throws(() => loaded.withOptions({ beta: true }), {
      name: "TypeError",
      message: "\"kind-a\" cannot change the asset kinds it handles."
    });
  });
});
