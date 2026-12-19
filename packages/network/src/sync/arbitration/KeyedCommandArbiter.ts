// Import Internal Dependencies
import type { NetworkCommandHeader } from "../types.ts";
import { ConflictTracker } from "./ConflictTracker.ts";

export interface Admission<TCommand> {
  readonly command: TCommand;
  commit(version?: number): void;
}

export type ConflictWrites =
  | { readonly scope?: string; readonly keys: readonly string[]; }
  | { readonly scope?: string; readonly reset: true; };

export interface KeyedCommandArbiterOptions<
  TCommand extends NetworkCommandHeader,
  TState
> {
  accepts(
    state: TState,
    command: TCommand
  ): boolean;
  writes(
    command: TCommand,
    state?: TState
  ): ConflictWrites;
  narrow?(
    command: TCommand,
    keep: readonly number[]
  ): TCommand | null;
}

export class KeyedCommandArbiter<
  TCommand extends NetworkCommandHeader,
  TState
> {
  #rules: KeyedCommandArbiterOptions<TCommand, TState>;
  #trackers = new Map<string, ConflictTracker>();

  constructor(
    rules: KeyedCommandArbiterOptions<TCommand, TState>
  ) {
    this.#rules = rules;
  }

  admit(
    state: TState,
    command: TCommand
  ): Admission<TCommand> | null {
    if (!this.#rules.accepts(state, command)) {
      return null;
    }

    const writes = this.#rules.writes(command, state);
    const tracker = this.#tracker(writes.scope);
    if ("reset" in writes) {
      return {
        command,
        commit: (version) => tracker.reset(command, version)
      };
    }

    const { narrowed, commit } = tracker.admit(command, writes.keys);
    if (narrowed === null) {
      return {
        command,
        commit
      };
    }

    const narrowedCommand = narrowed.length === 0 ?
      null :
      this.#rules.narrow?.(command, narrowed) ?? null;

    return narrowedCommand === null ? null : {
      command: narrowedCommand,
      commit
    };
  }

  restore(
    command: TCommand,
    version: number
  ): void {
    const writes = this.#rules.writes(command);
    const tracker = this.#tracker(writes.scope);
    if ("reset" in writes) {
      tracker.reset(command, version);
    }
    else {
      tracker.record(command, writes.keys, version);
    }
  }

  #tracker(
    scope = ""
  ): ConflictTracker {
    let tracker = this.#trackers.get(scope);
    if (tracker === undefined) {
      tracker = new ConflictTracker();
      this.#trackers.set(scope, tracker);
    }

    return tracker;
  }
}
