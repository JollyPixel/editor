// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  describeRefusal,
  describeSkippedStep,
  type HistoryRefusal
} from "#src/index.ts";

// CONSTANTS
const kWording = {
  changed: "its voxels moved since",
  closed: "its animation set is closed",
  peerName: (clientId: string) => (clientId === "alice" ? "Alice" : undefined)
};

describe("refusal messages", () => {
  test("describeRefusal words each reason, by default and with an editor's wording", () => {
    const cases: [HistoryRefusal, string, string][] = [
      [{ reason: "peer", clientId: "alice" }, "a peer changed it since", "Alice changed it since"],
      [{ reason: "peer", clientId: "bob" }, "a peer changed it since", "a peer changed it since"],
      [{ reason: "peer", clientId: null }, "it was changed since", "it was changed since"],
      [{ reason: "changed" }, "it was changed since", kWording.changed],
      [{ reason: "server" }, "the server refused it", "the server refused it"],
      [{ reason: "closed", documentId: "set" }, "it is gone", kWording.closed],
      [{ reason: "gone" }, "it is gone", "it is gone"]
    ];

    for (const [refusal, byDefault, worded] of cases) {
      assert.deepEqual([describeRefusal(refusal), describeRefusal(refusal, kWording)], [byDefault, worded]);
    }
  });

  test("describeSkippedStep names the step when it has a label", () => {
    const refused = { reason: "changed" } as const;

    assert.equal(describeSkippedStep({ label: "Paint", refused }), "Skipped \"Paint\": it was changed since");
    assert.equal(
      describeSkippedStep({ label: null, refused }, kWording),
      "Skipped a step: its voxels moved since"
    );
  });
});
