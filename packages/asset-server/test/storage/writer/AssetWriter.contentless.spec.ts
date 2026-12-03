// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";

// Import Internal Dependencies
import {
  ASSET_CREATED,
  AssetPathConflictError,
  UnknownAssetError,
  UnknownAssetKindError,
  binaryAssetKind,
  type AssetKindHandler,
  type BinaryAssetState
} from "#src/index.ts";
import { syncHarness } from "../../helpers/backend.ts";
import {
  counterHandler,
  linkHandler,
  ownerHandler
} from "../../helpers/kinds.ts";
import {
  bytes,
  text
} from "../../helpers/bytes.ts";

// CONSTANTS
const kActor: EventStore.Actor = {
  type: "user",
  id: "alice"
};

async function createdPaths(
  eventStore: EventStore.EventStore
): Promise<string[]> {
  return (await eventStore.reader.listAll({ eventTypePrefix: ASSET_CREATED }))
    .map((event) => (event.eventData as { path: string; }).path);
}

describe("AssetWriter — create without content", () => {
  test("writes the serialized default state of the kind", async() => {
    await using harness = await syncHarness({ handlers: [counterHandler()] });

    (await harness.writer.create({
      path: "a.counter",
      kind: "counter",
      actor: kActor
    })).unwrap();
    await harness.projector.flush();

    assert.strictEqual(text(await harness.source.read("a.counter")), "0");
  });

  test("creates each companion beside the owner, then the linked owner", async() => {
    await using harness = await syncHarness({
      handlers: [ownerHandler(), counterHandler()]
    });

    const owner = (await harness.writer.create({
      path: "maps/world.owner",
      kind: "owner",
      actor: kActor
    })).unwrap();
    await harness.projector.flush();

    const companion = harness.assetIndex.byPath("maps/world.counter");
    assert.strictEqual(companion?.kind, "counter");
    assert.deepEqual(await createdPaths(harness.eventStore), [
      "maps/world.counter",
      "maps/world.owner"
    ]);
    assert.strictEqual(text(await harness.source.read("maps/world.counter")), "0");
    assert.strictEqual(
      text(await harness.source.read("maps/world.owner")),
      companion.id
    );
    assert.deepEqual(
      (owner.eventData as { dependencies: unknown; }).dependencies,
      [{ id: companion.id, kind: "binary" }]
    );
  });

  test("links an existing companion at the owner's name instead of creating one", async() => {
    await using harness = await syncHarness({
      handlers: [ownerHandler(), counterHandler()]
    });
    const shared = (await harness.writer.create({
      path: "maps/world.counter",
      data: bytes("7"),
      actor: kActor
    })).unwrap();

    const owner = (await harness.writer.create({
      path: "maps/world.owner",
      kind: "owner",
      companions: { counter: shared.assetId },
      actor: kActor
    })).unwrap();
    await harness.projector.flush();

    assert.deepEqual(await createdPaths(harness.eventStore), [
      "maps/world.counter",
      "maps/world.owner"
    ]);
    assert.strictEqual(
      text(await harness.source.read("maps/world.owner")),
      shared.assetId
    );
    assert.deepEqual(
      (owner.eventData as { dependencies: unknown; }).dependencies,
      [{ id: shared.assetId, kind: "binary" }]
    );
  });

  test("refuses to link a missing, mismatched or unlisted companion", async() => {
    await using harness = await syncHarness({
      handlers: [ownerHandler(), counterHandler(), linkHandler()]
    });
    const other = (await harness.writer.create({
      path: "shared.link",
      kind: "link",
      actor: kActor
    })).unwrap();

    function create(
      companions: Record<string, string>
    ) {
      return harness.writer.create({
        path: "maps/world.owner",
        kind: "owner",
        companions,
        actor: kActor
      });
    }
    const missing = await create({ counter: "ghost" });
    const mismatched = await create({ counter: other.assetId });
    const unlisted = await create({ link: other.assetId });

    assert.ok(missing.val instanceof UnknownAssetError);
    assert.match(String(mismatched.val), /not of the companion kind "counter"/);
    assert.match(String(unlisted.val), /no companion kind "link"/);
    assert.deepEqual(await createdPaths(harness.eventStore), ["shared.link"]);
  });

  test("creates no companion for an asset given content", async() => {
    await using harness = await syncHarness({
      handlers: [ownerHandler(), counterHandler()]
    });

    (await harness.writer.create({
      path: "maps/world.owner",
      kind: "owner",
      data: bytes(""),
      actor: kActor
    })).unwrap();

    assert.deepEqual(await createdPaths(harness.eventStore), ["maps/world.owner"]);
  });

  test("suffixes the owner and its companions together on request", async() => {
    await using harness = await syncHarness({
      handlers: [ownerHandler(), counterHandler()]
    });
    (await harness.writer.create({
      path: "maps/world.counter",
      data: bytes("7"),
      actor: kActor
    })).unwrap();

    (await harness.writer.create({
      path: "maps/world.owner",
      kind: "owner",
      onPathConflict: "suffix",
      actor: kActor
    })).unwrap();

    assert.deepEqual(await createdPaths(harness.eventStore), [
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
    await using harness = await syncHarness({ handlers: [labelHandler] });
    (await harness.writer.create({
      path: "notes/todo.label",
      data: bytes(""),
      actor: kActor
    })).unwrap();

    (await harness.writer.create({
      path: "notes/todo.label",
      kind: "label",
      onPathConflict: "suffix",
      actor: kActor
    })).unwrap();
    await harness.projector.flush();

    assert.strictEqual(
      text(await harness.source.read("notes/todo-2.label")),
      "notes/todo-2.label"
    );
  });

  test("refuses a taken companion path without appending", async() => {
    await using harness = await syncHarness({
      handlers: [ownerHandler(), counterHandler()]
    });
    (await harness.writer.create({
      path: "maps/world.counter",
      data: bytes("7"),
      actor: kActor
    })).unwrap();

    const result = await harness.writer.create({
      path: "maps/world.owner",
      kind: "owner",
      actor: kActor
    });

    assert.strictEqual(result.ok, false);
    assert.ok(result.val instanceof AssetPathConflictError);
    assert.deepEqual(await createdPaths(harness.eventStore), ["maps/world.counter"]);
  });

  test("returns an unregistered companion kind as an error without appending", async() => {
    await using harness = await syncHarness({
      handlers: [ownerHandler(["ghost"])]
    });

    const result = await harness.writer.create({
      path: "maps/world.owner",
      kind: "owner",
      actor: kActor
    });

    assert.strictEqual(result.ok, false);
    assert.ok(result.val instanceof UnknownAssetKindError);
    assert.deepEqual(await createdPaths(harness.eventStore), []);
  });

  test("appends nothing when the owner cannot serialize its default state", async() => {
    await using harness = await syncHarness({
      handlers: [
        {
          ...ownerHandler(),
          serialize: () => Promise.reject(new Error("no default state"))
        },
        counterHandler()
      ]
    });

    const result = await harness.writer.create({
      path: "maps/world.owner",
      kind: "owner",
      actor: kActor
    });

    assert.strictEqual(result.ok, false);
    assert.match(result.val.message, /no default state/);
    assert.deepEqual(await createdPaths(harness.eventStore), []);
    assert.strictEqual(harness.assetIndex.byPath("maps/world.counter"), undefined);
  });
});
