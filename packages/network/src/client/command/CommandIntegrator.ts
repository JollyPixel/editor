// Import Internal Dependencies
import type { CommandReconciler } from "./CommandReconciler.ts";
import type {
  LedgerEntry,
  PendingLedger
} from "./PendingLedger.ts";
import { supersedes } from "../../sync/supersedes.ts";
import type { NetworkCommandHeader } from "../../sync/types.ts";

export interface CommandIntegratorOptions<
  TCommand extends NetworkCommandHeader
> {
  ledger: PendingLedger<TCommand>;
  reconciler: CommandReconciler<TCommand>;
  apply: (command: TCommand) => void;
  resync: () => void;
  unreplayable: (entry: LedgerEntry<TCommand>) => void;
}

export class CommandIntegrator<TCommand extends NetworkCommandHeader> {
  #ledger: PendingLedger<TCommand>;
  #reconciler: CommandReconciler<TCommand>;
  #apply: (command: TCommand) => void;
  #resync: () => void;
  #unreplayable: (entry: LedgerEntry<TCommand>) => void;
  #pendingKeys = new WeakMap<LedgerEntry<TCommand>, ReadonlySet<string> | null>();
  #keysByEntry: ReadonlySet<string>[] = [];

  constructor(
    options: CommandIntegratorOptions<TCommand>
  ) {
    this.#ledger = options.ledger;
    this.#reconciler = options.reconciler;
    this.#apply = options.apply;
    this.#resync = options.resync;
    this.#unreplayable = options.unreplayable;
  }

  integrate(
    command: TCommand,
    version?: number
  ): void {
    if (this.#ledger.size === 0) {
      this.#apply(command);

      return;
    }

    const keys = this.#reconciler.keys(command);
    if (keys === null || !this.#readPendingKeys()) {
      this.#rebase(command);
    }
    else {
      this.#integrateKeyed(command, keys, version);
    }
  }

  replayPending(): void {
    for (const entry of [...this.#ledger.entries]) {
      try {
        entry.applied = this.#reconciler.replay(entry.command);
      }
      catch {
        this.#unreplayable(entry);
      }
    }
  }

  #readPendingKeys(): boolean {
    const { entries } = this.#ledger;
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];
      const keys = entry.applied ? this.#readKeys(entry) : null;
      if (keys === null) {
        return false;
      }
      this.#keysByEntry[index] = keys;
    }
    this.#keysByEntry.length = entries.length;

    return true;
  }

  #readKeys(
    entry: LedgerEntry<TCommand>
  ): ReadonlySet<string> | null {
    let keys = this.#pendingKeys.get(entry);
    if (keys === undefined) {
      const written = this.#reconciler.keys(entry.command);
      keys = written === null ? null : new Set(written);
      this.#pendingKeys.set(entry, keys);
    }

    return keys;
  }

  #integrateKeyed(
    command: TCommand,
    keys: readonly string[],
    version: number | undefined
  ): void {
    const { entries } = this.#ledger;
    const keysByEntry = this.#keysByEntry;
    let keep: number[] | null = null;
    let outliving: Set<LedgerEntry<TCommand>> | null = null;
    for (let index = 0; index < keys.length; index++) {
      const key = keys[index];
      let outlived = false;
      for (let pending = 0; pending < entries.length; pending++) {
        const entry = entries[pending];
        if (
          keysByEntry[pending].has(key) &&
          supersedes(entry.command, command, version)
        ) {
          outliving ??= new Set();
          outliving.add(entry);
          outlived = true;
        }
      }
      if (!outlived) {
        keep?.push(index);
      }
      else if (keep === null) {
        keep = [];
        for (let kept = 0; kept < index; kept++) {
          keep.push(kept);
        }
      }
    }

    if (keep === null || outliving === null) {
      this.#apply(command);

      return;
    }
    if (keep.length === 0) {
      return;
    }

    const narrowed = this.#reconciler.narrow(command, keep);
    if (narrowed !== null) {
      this.#apply(narrowed);

      return;
    }

    this.#apply(command);
    for (const entry of outliving) {
      entry.applied = this.#reconciler.replay(entry.command);
    }
  }

  #rebase(
    command: TCommand
  ): void {
    if (!this.#reconciler.revert(this.#ledger.appliedCommands())) {
      this.#resync();

      return;
    }

    this.#apply(command);
    this.replayPending();
  }
}
