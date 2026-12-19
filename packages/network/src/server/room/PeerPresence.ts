// Import Internal Dependencies
import type { PeerMetadata } from "../../protocol/types.ts";
import { encodedLength } from "../../protocol/frame/Frame.ts";

// CONSTANTS
const kBracesLength = 2;
const kQuotesLength = 2;
// oxlint-disable-next-line eslint/no-control-regex
const kEscapedInJson = /["\\\u0000-\u001f\ud800-\udfff]/;
const kPatchLengths: number[] = [];

export class PeerPresence {
  #values: Record<string, unknown> = Object.create(null);
  #lengths = new Map<string, number>();
  #entriesLength = 0;

  get values(): PeerMetadata {
    return this.#values;
  }

  get length(): number {
    return jsonLength(this.#lengths.size, this.#entriesLength);
  }

  patchWithin(
    patch: PeerMetadata,
    limit: number
  ): boolean {
    let entries = this.#lengths.size;
    let entriesLength = this.#entriesLength;
    let patched = 0;
    for (const key in patch) {
      if (!Object.hasOwn(patch, key)) {
        continue;
      }

      const previous = this.#lengths.get(key);
      if (previous !== undefined) {
        entries--;
        entriesLength -= previous;
      }

      const value = patch[key];
      const length = value === undefined ? 0 : entryLength(key, value);
      if (length > 0) {
        entries++;
        entriesLength += length;
      }
      kPatchLengths[patched++] = length;
    }
    if (jsonLength(entries, entriesLength) > limit) {
      return false;
    }

    patched = 0;
    for (const key in patch) {
      if (!Object.hasOwn(patch, key)) {
        continue;
      }

      const length = kPatchLengths[patched++];
      this.#values[key] = patch[key];
      if (length === 0) {
        this.#lengths.delete(key);
      }
      else {
        this.#lengths.set(key, length);
      }
    }
    this.#entriesLength = entriesLength;

    return true;
  }
}

function jsonLength(
  entries: number,
  entriesLength: number
): number {
  return kBracesLength + entriesLength + Math.max(entries - 1, 0);
}

function entryLength(
  key: string,
  value: unknown
): number {
  const keyLength = kEscapedInJson.test(key) ?
    JSON.stringify(key).length :
    key.length + kQuotesLength;

  return keyLength + 1 + encodedLength(value);
}
