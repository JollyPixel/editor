// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandDocument,
  CommandHistory,
  KeyedGuard,
  type CommandChange,
  type HistoryKeys,
  type HistoryRegistration,
  type HistoryStepInfo
} from "#src/index.ts";

export type Scope = "build" | "paint";

interface SetCommand {
  key: string;
  value: number | undefined;
}

type SetChange = CommandChange<SetCommand, number | undefined>;

export class NumbersDocument extends CommandDocument<SetCommand, Record<string, number>, number | undefined> {
  readonly values: Map<string, number>;
  readonly locked: Set<string>;
  readonly changes: SetChange[] = [];
  readonly keys: HistoryKeys<SetCommand, unknown> = {
    written: ({ command }) => [command.key, command.key.replace(/\/.*/, "")],
    guard: (commands) => new KeyedGuard(commands.map(({ key }) => {
      return { key, read: () => this.values.get(key) };
    }))
  };
  scope: Scope | null = "build";

  constructor() {
    const values = new Map<string, number>();
    const locked = new Set<string>();
    super({
      accepts: ({ key }) => !locked.has(key),
      placeable: ({ key, value }) => {
        return { key: key === "taken" ? "free" : key, value };
      },
      apply: ({ key, value }) => {
        if (value === undefined) {
          values.delete(key);
        }
        else {
          values.set(key, value);
        }
      },
      load: (snapshot) => {
        values.clear();
        for (const [key, value] of Object.entries(snapshot)) {
          values.set(key, value);
        }
      },
      captureImage: ({ key }) => values.get(key),
      invert: ({ key }) => (key === "cursor" ? [] : [{ key, value: values.get(key) }]),
      restored: (images) => {
        return { restored: images.length };
      }
    });
    this.values = values;
    this.locked = locked;
    this.subscribe("change", (change) => this.changes.push(change));
  }

  set(
    key: string,
    value: number
  ): SetChange {
    assert.ok(this.commit({ key, value }), `"${key}" is locked`);
    const change = this.changes.at(-1);
    assert.ok(change);

    return change;
  }

  registration(
    id: string
  ): HistoryRegistration<Scope, SetCommand, number | undefined> {
    return {
      id,
      document: this,
      keys: this.keys,
      resolveScope: () => this.scope,
      label: ({ command }) => `Set ${command.key}`
    };
  }
}

export function setup(
  options: { synced?: boolean; limit?: number; } = {}
) {
  const history = new CommandHistory<Scope>({
    limit: options.limit
  });
  const document = new NumbersDocument();
  if (options.synced === true) {
    document.receipts.attach();
  }
  const unregister = history.register(document.registration("numbers"));
  const refused: HistoryStepInfo[] = [];
  const skipped: HistoryStepInfo[] = [];
  history.on("refused", (_scope, step) => refused.push(step));
  history.on("skipped", (_scope, step) => skipped.push(step));

  return {
    history,
    document,
    refused,
    skipped,
    unregister
  };
}
