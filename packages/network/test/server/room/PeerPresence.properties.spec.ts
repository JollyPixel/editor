// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { PeerPresence } from "#src/server/room/PeerPresence.ts";
import { encodedLength } from "#src/protocol/frame/Frame.ts";
import {
  arbitraryRecord,
  jsonPayload
} from "../../helpers/arbitraries/json.ts";

// CONSTANTS
const kPresencePatch = arbitraryRecord(
  fc.oneof(jsonPayload, fc.uint8Array({ maxLength: 16 }))
);

test("PeerPresence length is the encoded length of the merged presence after any patches", () => {
  fc.assert(
    fc.property(
      fc.array(kPresencePatch, { maxLength: 6 }),
      (patches) => {
        const presence = new PeerPresence();
        for (const patch of patches) {
          assert.ok(presence.patchWithin(patch, Infinity));
        }

        assert.strictEqual(
          presence.length,
          encodedLength(presence.values)
        );
      }
    )
  );
});

test("PeerPresence keeps its values when a patch would pass the limit", () => {
  fc.assert(
    fc.property(
      kPresencePatch,
      kPresencePatch,
      (held, patch) => {
        const presence = new PeerPresence();
        presence.patchWithin(held, Infinity);
        const expected = new PeerPresence();
        expected.patchWithin(held, Infinity);
        expected.patchWithin(patch, Infinity);
        const before = structuredClone({ ...presence.values });
        const { length } = presence;

        const applied = presence.patchWithin(patch, expected.length - 1);

        assert.strictEqual(applied, false);
        assert.strictEqual(presence.length, length);
        assert.deepStrictEqual({ ...presence.values }, before);
        assert.ok(presence.patchWithin(patch, expected.length));
        assert.strictEqual(presence.length, expected.length);
      }
    )
  );
});
