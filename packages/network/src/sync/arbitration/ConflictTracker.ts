// Import Internal Dependencies
import type { NetworkCommandHeader } from "../types.ts";
import {
  supersedes,
  type ConflictRecord
} from "../supersedes.ts";

export interface KeyAdmission {
  readonly narrowed: readonly number[] | null;
  commit(version?: number): void;
}

export class ConflictTracker {
  #lastByKey = new Map<string, ConflictRecord>();
  #floor: ConflictRecord | undefined;

  admit(
    command: NetworkCommandHeader,
    keys: readonly string[]
  ): KeyAdmission {
    let narrowed: number[] | null = null;
    let accepted: string[] | null = null;
    for (let index = 0; index < keys.length; index++) {
      const key = keys[index];
      if (supersedes(command, this.#lastByKey.get(key) ?? this.#floor)) {
        narrowed?.push(index);
        accepted?.push(key);
      }
      else if (narrowed === null) {
        narrowed = [];
        accepted = keys.slice(0, index);
        for (let kept = 0; kept < index; kept++) {
          narrowed.push(kept);
        }
      }
    }
    const recorded = accepted ?? keys;

    return {
      narrowed,
      commit: (version) => this.record(command, recorded, version)
    };
  }

  record(
    command: NetworkCommandHeader,
    keys: readonly string[],
    version?: number
  ): void {
    const header = toRecord(command, version);
    for (const key of keys) {
      this.#lastByKey.set(key, header);
    }
  }

  reset(
    command: NetworkCommandHeader,
    version?: number
  ): void {
    this.#lastByKey.clear();
    this.#floor = toRecord(command, version);
  }
}

function toRecord(
  command: NetworkCommandHeader,
  version: number | undefined
): ConflictRecord {
  const { clientId, seq, timestamp } = command;

  return version === undefined ?
    {
      clientId,
      seq,
      timestamp
    } :
    {
      clientId,
      seq,
      timestamp,
      version
    };
}
