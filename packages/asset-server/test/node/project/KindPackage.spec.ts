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
  kindDescriptor,
  kindPackage,
  loadedKind,
  packageLoader
} from "../../helpers/kindPackages.ts";
import { tileHandler } from "../../helpers/kinds.ts";

describe("KindPackage", () => {
  test("builds the handlers of ASSET_KINDS with its options", async() => {
    const received: object[] = [];
    const loaded = await KindPackage.load(
      "kind-a",
      { size: 8 },
      packageLoader({
        "kind-a": {
          ASSET_KINDS: kindPackage(["alpha", "beta"], received)
        }
      })
    );

    assert.strictEqual(loaded.name, "kind-a");
    assert.deepEqual(loaded.options, { size: 8 });
    assert.deepEqual(received, [{ size: 8 }]);
    assert.deepEqual(
      loaded.handlers.map((handler) => handler.kind),
      ["alpha", "beta"]
    );
    assert.deepEqual(
      loaded.descriptors,
      [loadedKind("alpha"), loadedKind("beta")]
    );
  });

  test("describes conversions, companions, the accepted content and previews", async() => {
    const kinds = kindPackage(["alpha", "beta"]);
    const loaded = await KindPackage.load("kind-a", {}, packageLoader({
      "kind-a": {
        ASSET_KINDS: {
          ...kinds,
          handlers: () => kinds.handlers().map((handler) => (
            handler.kind === "alpha" ?
              {
                ...handler,
                maxContentBytes: 2048,
                conversions: {
                  ".png": async(content: Uint8Array) => {
                    return { content };
                  }
                },
                companions: [
                  {
                    kind: "beta",
                    link: () => undefined
                  }
                ],
                preview: () => Promise.resolve(null)
              } :
              handler
          ))
        }
      }
    }));

    assert.deepEqual(loaded.descriptors, [
      {
        ...loadedKind("alpha", [".png"]),
        companions: ["beta"],
        maxContentBytes: 2048,
        preview: "server"
      },
      loadedKind("beta")
    ]);
  });

  test("lists the extensions of the part files a kind stores beside its content", async() => {
    const loaded = await KindPackage.load("kind-tiles", {}, packageLoader({
      "kind-tiles": {
        ASSET_KINDS: {
          ...kindPackage(["tiles"]),
          handlers: () => [tileHandler()]
        }
      }
    }));

    assert.deepEqual(loaded.descriptors, [
      {
        ...loadedKind("tiles"),
        parts: [".tile"]
      }
    ]);
  });

  test("keeps a descriptor that refuses empty creation", async() => {
    const kinds = kindPackage(["alpha"]);
    const loaded = await KindPackage.load("kind-a", {}, packageLoader({
      "kind-a": {
        ASSET_KINDS: {
          ...kinds,
          descriptors: [
            {
              ...kindDescriptor("alpha"),
              creatable: false
            }
          ]
        }
      }
    }));

    assert.deepEqual(loaded.descriptors, [
      {
        ...loadedKind("alpha"),
        creatable: false
      }
    ]);
  });

  test("names a package that cannot be loaded", async() => {
    await assert.rejects(
      KindPackage.load("missing-kind", {}, packageLoader({})),
      {
        name: "TypeError",
        message: "Cannot load the kind package \"missing-kind\"."
      }
    );
  });

  test("names a package without an ASSET_KINDS export", async() => {
    const exports = [
      null,
      {
        kinds: kindPackage(["alpha"])
      },
      {
        ASSET_KINDS: {
          descriptors: []
        }
      },
      {
        ASSET_KINDS: {
          ...kindPackage(["alpha"]),
          optionsSchema: undefined
        }
      },
      {
        ASSET_KINDS: {
          ...kindPackage(["alpha"]),
          optionsSchema: { type: "object" }
        }
      }
    ];

    for (const value of exports) {
      await assert.rejects(
        KindPackage.load("kind-a", {}, packageLoader({ "kind-a": value })),
        {
          name: "TypeError",
          message: "\"kind-a\" does not export \"ASSET_KINDS\"."
        }
      );
    }
  });

  test("names a package exporting invalid descriptors", async() => {
    await assert.rejects(
      KindPackage.load("kind-a", {}, packageLoader({
        "kind-a": {
          ASSET_KINDS: {
            ...kindPackage(["alpha"]),
            descriptors: [{ kind: "alpha" }]
          }
        }
      })),
      {
        name: "TypeError",
        message: "\"kind-a\" exports invalid \"ASSET_KINDS\" descriptors."
      }
    );
  });

  test("rejects a descriptor whose kind it does not handle", async() => {
    await assert.rejects(
      KindPackage.load("kind-a", {}, packageLoader({
        "kind-a": {
          ASSET_KINDS: {
            ...kindPackage(["alpha"]),
            descriptors: [kindDescriptor("beta")]
          }
        }
      })),
      {
        name: "TypeError",
        message: "\"kind-a\" describes the asset kind \"beta\" without handling it."
      }
    );
  });

  test("names a package receiving options its schema rejects", async() => {
    const received: object[] = [];

    await assert.rejects(
      KindPackage.load("kind-a", { size: "8" }, packageLoader({
        "kind-a": {
          ASSET_KINDS: {
            ...kindPackage(["alpha"], received),
            optionsSchema: z.object({
              size: z.optional(z.number())
            })
          }
        }
      })),
      (error) => error instanceof TypeError &&
        error.message.startsWith("\"kind-a\" received invalid options:") &&
        error.message.includes("/size")
    );
    assert.deepEqual(received, []);
  });

  test("withOptions rebuilds the handlers after checking the new options", async() => {
    const received: object[] = [];
    const loaded = await KindPackage.load("kind-a", { size: 8 }, packageLoader({
      "kind-a": {
        ASSET_KINDS: {
          ...kindPackage(["alpha"], received),
          optionsSchema: z.object({
            size: z.optional(z.number())
          })
        }
      }
    }));

    const resized = loaded.withOptions({ size: 16 });

    assert.deepEqual(resized.options, { size: 16 });
    assert.deepEqual(received, [{ size: 8 }, { size: 16 }]);
    assert.throws(() => loaded.withOptions({ size: "16" }), TypeError);
    assert.deepEqual(loaded.options, { size: 8 });
  });

  test("withOptions refuses options that change the handled asset kinds", async() => {
    const alpha = kindPackage(["alpha"]);
    const alphaBeta = kindPackage(["alpha", "beta"]);
    const loaded = await KindPackage.load("kind-a", {}, packageLoader({
      "kind-a": {
        ASSET_KINDS: {
          ...alpha,
          handlers: (options: { beta?: boolean; } = {}) => (
            options.beta ? alphaBeta : alpha
          ).handlers(options)
        }
      }
    }));

    assert.throws(() => loaded.withOptions({ beta: true }), {
      name: "TypeError",
      message: "\"kind-a\" cannot change the asset kinds it handles."
    });
  });
});
