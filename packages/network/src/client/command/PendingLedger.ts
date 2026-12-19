// Import Third-party Dependencies
import type { ChangeReceipts } from "@jolly-pixel/history";

// Import Internal Dependencies
import type { NetworkCommandHeader } from "../../sync/types.ts";

export interface SentChange {
  readonly basis?: number;
}

export interface SentReceipt {
  readonly change: SentChange;
  readonly receipts: ChangeReceipts<SentChange>;
}

export interface ChangeOutbox {
  restore(): readonly NetworkCommandHeader[];
  keep(
    command: NetworkCommandHeader
  ): void;
  drop(
    command: NetworkCommandHeader
  ): void;
}

export interface LedgerEntry<TCommand extends NetworkCommandHeader> {
  readonly command: TCommand;
  readonly receipt: SentReceipt | null;
  sent: boolean;
  applied: boolean;
}

export class PendingLedger<TCommand extends NetworkCommandHeader> {
  #entries: LedgerEntry<TCommand>[] = [];
  #outbox: ChangeOutbox | null = null;

  get size(): number {
    return this.#entries.length;
  }

  get entries(): readonly LedgerEntry<TCommand>[] {
    return this.#entries;
  }

  keepIn(
    outbox: ChangeOutbox
  ): void {
    this.#outbox = outbox;
    this.#entries = outbox.restore().map((command) => {
      return {
        command: command as TCommand,
        receipt: null,
        sent: command.seq > 0,
        applied: false
      };
    });
  }

  add(
    entry: LedgerEntry<TCommand>
  ): void {
    this.#entries.push(entry);
    this.#outbox?.keep(entry.command);
  }

  markSent(
    entry: LedgerEntry<TCommand>,
    clientId: string | null,
    seq: number
  ): void {
    Object.assign(entry.command, {
      clientId,
      seq
    });
    entry.sent = true;
    this.#outbox?.keep(entry.command);
  }

  takeUnsent(): LedgerEntry<TCommand>[] {
    return this.#entries.filter((entry) => !entry.sent);
  }

  markUnsent(): void {
    for (const entry of this.#entries) {
      entry.sent = false;
    }
  }

  acknowledge(
    clientId: string | null,
    seq: number
  ): LedgerEntry<TCommand>[] {
    const entries = this.#entries;
    let remaining = 0;
    while (remaining < entries.length) {
      const { sent, command } = entries[remaining];
      if (!sent || command.clientId !== clientId || command.seq > seq) {
        break;
      }
      remaining++;
    }

    const acknowledged = entries.splice(0, remaining);
    if (this.#outbox !== null) {
      for (const { command } of acknowledged) {
        this.#outbox.drop(command);
      }
    }

    return acknowledged;
  }

  sentAs(
    clientId: string | null,
    seq: number
  ): LedgerEntry<TCommand> | undefined {
    return this.#entries.find(
      (entry) => entry.sent &&
        entry.command.clientId === clientId &&
        entry.command.seq === seq
    );
  }

  discard(
    entry: LedgerEntry<TCommand>
  ): void {
    this.#entries = this.#entries.filter((kept) => kept !== entry);
    this.#outbox?.drop(entry.command);
  }

  appliedCommands(): TCommand[] {
    return this.#entries
      .filter((entry) => entry.applied)
      .map((entry) => entry.command);
  }

  clear(): void {
    this.#entries = [];
    this.#outbox = null;
  }
}
