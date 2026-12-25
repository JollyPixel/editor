// Import Node.js Dependencies
import assert from "node:assert/strict";

export interface PayloadParser {
  parse(payload: unknown): { readonly ok: boolean; };
}

export function assertVerdicts(
  parser: PayloadParser,
  accepted: Iterable<object>,
  rejected: Iterable<object>,
  base: object = {}
): void {
  for (const [payloads, verdict] of [[accepted, true], [rejected, false]] as const) {
    for (const payload of payloads) {
      assert.equal(
        parser.parse({ ...base, ...payload }).ok,
        verdict,
        JSON.stringify(payload)
      );
    }
  }
}
