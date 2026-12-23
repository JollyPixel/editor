// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MessageParser } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  CATALOG_APPLIED,
  CATALOG_CHANGED,
  CATALOG_CREATE,
  CATALOG_DELETE,
  CATALOG_PLAN,
  CATALOG_RENAME,
  CATALOG_RESTORE,
  CATALOG_TAG,
  CATALOG_UNTAG
} from "#src/index.ts";
import {
  catalogCommandProtocol,
  catalogMessageProtocol
} from "#src/catalog/protocol.schema.ts";
import { bytes } from "../helpers/bytes.ts";

type ProtocolCase = [valid: boolean, message: { type: string; [key: string]: unknown; }];

function assertParsed(
  protocol: typeof catalogCommandProtocol | typeof catalogMessageProtocol,
  cases: ProtocolCase[]
): void {
  const parser = MessageParser.fromProtocol(protocol);
  for (const [valid, message] of cases) {
    assert.strictEqual(
      parser.parse({ requestId: "r1", ...message }).ok,
      valid,
      JSON.stringify(message).slice(0, 120)
    );
  }
}

describe("catalogCommandProtocol", () => {
  test("takes a non-empty list for rename and delete, and content with a format", () => {
    assertParsed(catalogCommandProtocol, [
      [true, { type: CATALOG_RENAME, renames: [{ assetId: "a1", to: "b.png" }] }],
      [true, { type: CATALOG_DELETE, assetIds: ["a1"], force: true }],
      [false, { type: CATALOG_RENAME, renames: [] }],
      [false, { type: CATALOG_DELETE, assetIds: [] }],
      [false, { type: CATALOG_RENAME, assetId: "a1", to: "b.png" }],
      [false, { type: CATALOG_DELETE, assetId: "a1" }],
      [true, { type: CATALOG_CREATE, path: "a.counter", from: ".tally", content: bytes("|") }],
      [false, { type: CATALOG_CREATE, path: "a.counter", from: ".tally" }]
    ]);
  });

  test("limits tag names and messages", () => {
    const names: [valid: boolean, type: string, name: string][] = [
      [true, CATALOG_TAG, "v1.0_final-2"],
      [true, CATALOG_TAG, "x".repeat(64)],
      [false, CATALOG_TAG, "x".repeat(65)],
      [false, CATALOG_TAG, ""],
      [false, CATALOG_TAG, "-draft"],
      [false, CATALOG_TAG, "restore/12"],
      [true, CATALOG_UNTAG, "restore/12"],
      [true, CATALOG_RESTORE, "restore/12"],
      [false, CATALOG_RESTORE, ""],
      [false, CATALOG_UNTAG, "x".repeat(65)]
    ];
    const messages: [valid: boolean, length: number][] = [
      [true, 4_096],
      [false, 4_097]
    ];

    assertParsed(catalogCommandProtocol, [
      ...names.map(([valid, type, name]): ProtocolCase => [
        valid,
        { type, assetId: "a1", name }
      ]),
      ...messages.map(([valid, length]): ProtocolCase => [
        valid,
        { type: CATALOG_TAG, assetId: "a1", name: "v1", message: "x".repeat(length) }
      ])
    ]);
  });
});

describe("catalogMessageProtocol", () => {
  test("accepts a deletion change with a null record, not a partial record", () => {
    assertParsed(catalogMessageProtocol, [
      [true, {
        type: CATALOG_CHANGED,
        changes: [{ eventType: "asset.deleted", assetId: "a1", record: null }]
      }],
      [false, {
        type: CATALOG_CHANGED,
        changes: [{
          eventType: "asset.created",
          assetId: "a1",
          record: { id: "a1", kind: "binary" }
        }]
      }]
    ]);
  });

  test("checks each applied reply against its command", () => {
    assertParsed(catalogMessageProtocol, [
      [true, { type: CATALOG_APPLIED, command: CATALOG_CREATE, assetId: "a1" }],
      [false, { type: CATALOG_APPLIED, command: CATALOG_CREATE, path: "a.png" }],
      [false, { type: CATALOG_APPLIED, command: CATALOG_PLAN, plan: { live: [] } }],
      [true, { type: CATALOG_APPLIED, command: CATALOG_DELETE, applied: 0, failure: "refused" }],
      [false, { type: CATALOG_APPLIED, command: CATALOG_RENAME, assetId: "a1" }]
    ]);
  });
});
