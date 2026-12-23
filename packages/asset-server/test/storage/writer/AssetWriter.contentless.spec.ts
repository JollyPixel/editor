// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Err } from "@openally/result";

// Import Internal Dependencies
import {
  AssetPathConflictError,
  UnknownAssetError,
  UnknownAssetKindError,
  binaryAssetKind,
  type AnyAssetKindHandler,
  type AssetKindHandler,
  type BinaryAssetState,
  type CreateAssetInput
} from "#src/index.ts";
import {
  ACTOR,
  syncHarness,
  type SyncHarness
} from "../../helpers/backend.ts";
import {
  counterHandler,
  linkHandler,
  ownerHandler
} from "../../helpers/kinds.ts";
import { bytes } from "../../helpers/bytes.ts";

function ownerHarness(
  ...handlers: AnyAssetKindHandler[]
): Promise<SyncHarness> {
  return syncHarness({
    handlers: [ownerHandler(), counterHandler(), linkHandler(), ...handlers]
  });
}

function createOwner(
  harness: SyncHarness,
  options: Partial<CreateAssetInput> = {}
) {
  return harness.writer.create({
    path: "maps/world.owner",
    kind: "owner",
    actor: ACTOR,
    ...options
  } as CreateAssetInput);
}

async function createdPaths(
  harness: SyncHarness
): Promise<string[]> {
  return (await harness.lifecycle())
    .map((event) => (event.eventData as { path: string; }).path);
}

describe("AssetWriter — create without content", () => {
  test("creates each companion beside the owner, then the linked owner", async() => {
    await using harness = await ownerHarness();

    const owner = (await createOwner(harness)).unwrap();
    await harness.projector.flush();

    const companion = harness.assetIndex.byPath("maps/world.counter");
    assert.ok(companion);
    assert.strictEqual(companion.kind, "counter");
    assert.deepEqual(await createdPaths(harness), [
      "maps/world.counter",
      "maps/world.owner"
    ]);
    assert.deepEqual(await harness.files(), {
      "maps/world.counter": "0",
      "maps/world.owner": companion.id
    });
    assert.partialDeepStrictEqual(owner.eventData, {
      dependencies: [{ id: companion.id, kind: "binary" }]
    });
  });

  test("links an existing companion instead of creating one", async() => {
    await using harness = await ownerHarness();
    const { assetId } = await harness.create("maps/world.counter", "7");

    const owner = (await createOwner(harness, {
      companions: { counter: assetId }
    })).unwrap();
    await harness.projector.flush();

    assert.deepEqual(await harness.files(), {
      "maps/world.counter": "7",
      "maps/world.owner": assetId
    });
    assert.partialDeepStrictEqual(owner.eventData, {
      dependencies: [{ id: assetId, kind: "binary" }]
    });
  });

  test("refuses to link a missing, mismatched or unlisted companion", async() => {
    await using harness = await ownerHarness();
    const { assetId } = await harness.create("shared.link");

    const missing = await createOwner(harness, { companions: { counter: "ghost" } });
    const mismatched = await createOwner(harness, { companions: { counter: assetId } });
    const unlisted = await createOwner(harness, { companions: { link: assetId } });

    assert.ok(missing.val instanceof UnknownAssetError);
    assert.match(String(mismatched.val), /not of the companion kind "counter"/);
    assert.match(String(unlisted.val), /no companion kind "link"/);
    assert.deepEqual(await createdPaths(harness), ["shared.link"]);
  });

  test("creates no companion for an asset given content", async() => {
    await using harness = await ownerHarness();

    (await createOwner(harness, { data: bytes("") })).unwrap();

    assert.deepEqual(await createdPaths(harness), ["maps/world.owner"]);
  });

  test("refuses a taken companion path, or suffixes the group on request", async() => {
    await using harness = await ownerHarness();
    await harness.create("maps/world.counter", "7");

    const refused = await createOwner(harness);
    assert.ok(refused.val instanceof AssetPathConflictError);
    assert.deepEqual(await createdPaths(harness), ["maps/world.counter"]);

    (await createOwner(harness, { onPathConflict: "suffix" })).unwrap();
    assert.deepEqual(await createdPaths(harness), [
      "maps/world.counter",
      "maps/world-2.counter",
      "maps/world-2.owner"
    ]);
  });

  test("builds the default state at the path the asset is written to", async() => {
    const labelHandler: AssetKindHandler<BinaryAssetState> = {
      ...binaryAssetKind,
      kind: "label",
      extensions: { ".label": "text/plain; charset=utf-8" },
      create: (_assetId, path) => {
        return { bytes: bytes(path?.toString() ?? "") };
      }
    };
    await using harness = await ownerHarness(labelHandler);
    await harness.create("notes/todo.label", "");

    (await harness.writer.create({
      path: "notes/todo.label",
      onPathConflict: "suffix",
      actor: ACTOR
    })).unwrap();
    await harness.projector.flush();

    assert.strictEqual(await harness.read("notes/todo-2.label"), "notes/todo-2.label");
  });

  test("an owner that cannot be appended takes its new companions back", async(t) => {
    await using harness = await ownerHarness();
    const { writer } = harness.eventStore;
    const append = writer.append.bind(writer);
    t.mock.method(writer, "append", (input: Parameters<typeof append>[0]) => {
      if (input.assetType === "owner") {
        const error = new Error("disk full");

        return Promise.resolve(Err(error));
      }

      return append(input);
    });

    const result = await createOwner(harness);
    await harness.projector.flush();

    assert.throws(() => result.unwrap(), /disk full/);
    assert.deepEqual(await harness.files(), {});
    assert.strictEqual(harness.assetIndex.size, 0);
  });

  test("appends nothing for an invalid companion kind or default state", async() => {
    const refused = [
      {
        handlers: [ownerHandler(["ghost"])],
        error: UnknownAssetKindError
      },
      {
        handlers: [ownerHandler(["counter", "counter"]), counterHandler()],
        error: /without a distinct extension/
      },
      {
        handlers: [
          {
            ...ownerHandler(),
            serialize: () => Promise.reject(new Error("no default state"))
          },
          counterHandler()
        ],
        error: /no default state/
      }
    ];

    for (const { handlers, error } of refused) {
      await using harness = await syncHarness({ handlers });

      const result = await createOwner(harness);

      assert.throws(() => result.unwrap(), error);
      assert.deepEqual(await createdPaths(harness), []);
      assert.strictEqual(harness.assetIndex.size, 0);
    }
  });
});
