// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { ContentRefs } from "#src/index.ts";
import {
  ContentUnavailableError,
  resolveBinarySnapshot
} from "#src/client/index.ts";
import { createContentHandler } from "#src/node/contentHandler.ts";
import { bytes } from "../helpers/bytes.ts";
import { sha256Hex } from "../helpers/hash.ts";
import { serveHandler } from "../helpers/httpServer.ts";
import {
  blobRoom,
  fetchFrom,
  joinOverLoopback,
  LARGE_CONTENT
} from "../helpers/live/contentRefs.ts";

describe("content refs", () => {
  test("a room serves its last two contents, until it is evicted", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const refs = new ContentRefs();
    await using harness = await blobRoom(refs);
    await harness.join("A");
    const first = harness.lastRef("A");

    await harness.sync.update(harness.assetId, "second content");
    await harness.join("B");
    const second = harness.lastRef("A");
    assert.strictEqual(second.hash, sha256Hex(bytes("second content")));
    assert.deepEqual(harness.lastRef("B"), second);
    assert.deepEqual(refs.read(second.hash, second.ticket)?.bytes, bytes("second content"));
    assert.deepEqual(refs.read(first.hash, first.ticket)?.bytes, LARGE_CONTENT);
    assert.strictEqual(refs.read(first.hash, second.ticket), null, "the ticket of another content");

    await harness.sync.update(harness.assetId, "third content");
    await harness.join("C");
    const third = harness.lastRef("C");
    assert.strictEqual(refs.read(first.hash, first.ticket), null);
    assert.ok(refs.read(second.hash, second.ticket));

    for (const member of ["A", "B", "C"]) {
      await harness.leave(member);
    }
    t.mock.timers.tick(1_000);
    await harness.server.settled(harness.room);
    assert.strictEqual(refs.read(second.hash, second.ticket), null);
    assert.strictEqual(refs.read(third.hash, third.ticket), null);
  });

  test("sends the bytes inline up to refAbove, or without content refs", async() => {
    const cases = [
      { data: bytes("tiny"), refs: new ContentRefs() },
      { data: LARGE_CONTENT, refs: undefined }
    ];
    for (const { data, refs } of cases) {
      await using harness = await blobRoom(refs, data);

      await harness.join("A");

      assert.deepEqual(harness.lastContent("A"), data);
    }
  });
});

describe("resolveBinarySnapshot", () => {
  test("fetches the content of a ref, without asking the room", async(t) => {
    const refs = new ContentRefs();
    await using server = await serveHandler(createContentHandler(refs));
    await using harness = await blobRoom(refs);
    fetchFrom(t, server.origin);
    using joined = joinOverLoopback(harness);

    const ref = await joined.snapshot;
    const send = t.mock.method(joined.room, "send");

    assert.deepEqual(ref, {
      type: "ref",
      hash: sha256Hex(LARGE_CONTENT),
      size: LARGE_CONTENT.byteLength,
      ticket: ref.ticket
    });
    assert.deepEqual(await resolveBinarySnapshot(ref, joined.room), LARGE_CONTENT);
    assert.strictEqual(send.mock.callCount(), 0);
  });

  test("falls back to the inline snapshot of a live or tag room", async(t) => {
    await using server = await serveHandler(createContentHandler(new ContentRefs()));
    await using harness = await blobRoom(new ContentRefs());
    fetchFrom(t, server.origin);

    for (const roomName of [harness.room, await harness.tag("v1")]) {
      using joined = joinOverLoopback(harness, roomName);
      const ref = await joined.snapshot;

      assert.strictEqual(ref.type, "ref", roomName);
      assert.deepEqual(await resolveBinarySnapshot(ref, joined.room), LARGE_CONTENT);
    }
  });

  test("ignores the body of an error response, even of the expected size", async(t) => {
    await using harness = await blobRoom(new ContentRefs());
    using joined = joinOverLoopback(harness);
    const ref = await joined.snapshot;
    t.mock.method(globalThis, "fetch", async() => new Response(new Uint8Array(ref.size), {
      status: 502
    }));

    assert.deepEqual(await resolveBinarySnapshot(ref, joined.room), LARGE_CONTENT);
  });

  test("rejects when the room does not answer in time, or is left", async(t) => {
    await using harness = await blobRoom(new ContentRefs());
    t.mock.method(globalThis, "fetch", () => Promise.reject(new TypeError("fetch failed")));
    t.mock.timers.enable({ apis: ["setTimeout"] });

    for (const end of ["timeout", "left"]) {
      using joined = joinOverLoopback(harness);
      const ref = await joined.snapshot;
      t.mock.method(joined.room, "send", () => undefined);
      const resolving = Promise.resolve(resolveBinarySnapshot(ref, joined.room));
      await setImmediate();

      if (end === "left") {
        joined.room.leave();
      }
      else {
        t.mock.timers.tick(30_000);
      }

      await assert.rejects(resolving, ContentUnavailableError, end);
    }
  });
});
