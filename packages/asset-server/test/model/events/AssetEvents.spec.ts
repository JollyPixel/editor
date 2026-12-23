// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { sha256Hex } from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  ASSET_CREATED,
  ASSET_DELETED,
  ASSET_RENAMED,
  ASSET_UPDATED,
  describeRejection,
  parseAssetEvent,
  writeData
} from "#src/index.ts";
import { bytes } from "../../helpers/bytes.ts";
import { assetEvent } from "../../helpers/events.ts";

// CONSTANTS
const kWriteData = {
  path: "a.png",
  kind: "binary",
  hash: "h1",
  size: 5,
  content: { type: "inline", data: bytes("hello") }
};
const kRenamedData = {
  from: "a.png",
  to: "b.png",
  kind: "binary",
  hash: "h1"
};
const kDeletedData = {
  path: "a.png",
  kind: "binary"
};

function base64Content(
  data: string
) {
  return { type: "inline", encoding: "base64", data };
}

describe("parseAssetEvent", () => {
  test("returns the payload of each lifecycle type, unknown fields included", () => {
    const payloads = [
      [ASSET_CREATED, kWriteData],
      [ASSET_UPDATED, kWriteData],
      [ASSET_RENAMED, kRenamedData],
      [ASSET_DELETED, kDeletedData]
    ] as const;

    for (const [eventType, payload] of payloads) {
      const eventData = { ...payload, addedByANewerWriter: true };
      const event = assetEvent(eventType, structuredClone(eventData));

      const parsed = parseAssetEvent(event).unwrap();

      assert.strictEqual(parsed.eventType, eventType);
      assert.deepEqual(parsed.eventData, eventData);
      assert.deepEqual(event.eventData, eventData);
    }
  });

  test("rejects a payload it cannot read, naming the offending field", () => {
    const { path: _path, ...pathless } = kWriteData;
    const { kind: _kind, ...kindless } = kWriteData;
    const { hash: _hash, ...hashless } = kWriteData;
    const { size: _size, ...sizeless } = kWriteData;
    const { content: _content, ...contentless } = kWriteData;
    const rejections = [
      [ASSET_CREATED, pathless, "malformed", /path/],
      [ASSET_CREATED, kindless, "malformed", /kind/],
      [ASSET_CREATED, hashless, "malformed", /hash/],
      [ASSET_CREATED, sizeless, "malformed", /size/],
      [ASSET_CREATED, contentless, "malformed", /content/],
      [ASSET_CREATED, { ...kWriteData, size: "5" }, "malformed", /\/size/],
      [ASSET_CREATED, kRenamedData, "malformed", /path/],
      [ASSET_RENAMED, kWriteData, "malformed", /from/],
      [
        ASSET_CREATED,
        { ...kWriteData, content: { type: "inline", encoding: "utf8", data: "hello" } },
        "malformed",
        /\/content/
      ],
      [
        ASSET_UPDATED,
        { ...kWriteData, content: base64Content("not base64") },
        "malformed",
        /^\/content\/data must be base64$/
      ],
      [
        ASSET_UPDATED,
        { ...kWriteData, parts: { a: { hash: "h", size: 1, content: base64Content("?") } } },
        "malformed",
        /^\/parts\/a\/content\/data must be base64$/
      ],
      [
        ASSET_CREATED,
        { ...kWriteData, content: { type: "ref", hash: "h1", size: 5 } },
        "unsupported",
        /^content references are not supported yet$/
      ],
      ["counter.incremented", {}, "foreign", /^event belongs to another domain$/],
      ...[null, undefined, "a.png", 42].map(
        (eventData) => [ASSET_CREATED, eventData, "malformed", /./] as const
      )
    ] as const;

    for (const [eventType, eventData, reason, detail] of rejections) {
      const parsed = parseAssetEvent(assetEvent(eventType, eventData));

      assert.ok(parsed.err, `${eventType} ${JSON.stringify(eventData)}`);
      assert.strictEqual(parsed.val.reason, reason);
      assert.match(describeRejection(parsed.val), detail);
    }
  });

  test("a stored base64 write event parses to bytes, parts included", () => {
    const kept = { hash: "h3", size: 1, at: 1 };

    const parsed = parseAssetEvent(assetEvent(ASSET_UPDATED, {
      ...kWriteData,
      content: base64Content("+vv8/Q=="),
      parts: {
        a: { hash: "h2", size: 2, content: base64Content("AAE=") },
        b: kept
      }
    })).unwrap();

    assert.deepEqual(parsed.eventData, {
      ...kWriteData,
      content: { type: "inline", data: Uint8Array.of(250, 251, 252, 253) },
      parts: {
        a: {
          hash: "h2",
          size: 2,
          content: { type: "inline", data: Uint8Array.of(0, 1) }
        },
        b: kept
      }
    });
  });
});

describe("writeData", () => {
  test("snapshots bytes, parts and references before hashing", async() => {
    const data = Buffer.from([0, 1, 2, 3]);
    const part = Buffer.from([4]);
    const dependencies = [{ id: "original", kind: "binary" }];
    const pending = writeData("a.bin", "binary", data.subarray(1, 3), dependencies, {
      written: new Map([["p", part]])
    });
    data.fill(9);
    part.fill(9);
    dependencies[0].id = "changed";
    dependencies.push({ id: "added", kind: "binary" });

    assert.deepEqual(await pending, {
      path: "a.bin",
      kind: "binary",
      hash: await sha256Hex(Uint8Array.of(1, 2)),
      size: 2,
      content: { type: "inline", data: Uint8Array.of(1, 2) },
      parts: {
        p: {
          hash: await sha256Hex(Uint8Array.of(4)),
          size: 1,
          content: { type: "inline", data: Uint8Array.of(4) }
        }
      },
      dependencies: [{ id: "original", kind: "binary" }]
    });
  });
});
