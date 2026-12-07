export interface SettingsChangeLine {
  key: string;
  before: string;
  after: string;
}

// CONSTANTS
const kRootKey = "value";

export class SettingsDiff {
  readonly changed: readonly SettingsChangeLine[];
  readonly unchanged: number;

  constructor(
    before: unknown,
    after: unknown
  ) {
    const left = flatten(before);
    const right = flatten(after);
    const keys = new Set([...left.keys(), ...right.keys()]);
    const changed: SettingsChangeLine[] = [];
    for (const key of keys) {
      const was = left.get(key);
      const is = right.get(key);
      if (JSON.stringify(was) !== JSON.stringify(is)) {
        changed.push({
          key,
          before: format(was),
          after: format(is)
        });
      }
    }

    this.changed = changed;
    this.unchanged = keys.size - changed.length;
  }
}

function flatten(
  value: unknown
): Map<string, unknown> {
  const leaves = new Map<string, unknown>();
  if (isRecord(value)) {
    collect(value, "", leaves);
  }
  else if (value !== undefined) {
    leaves.set(kRootKey, value);
  }

  return leaves;
}

function collect(
  record: Record<string, unknown>,
  prefix: string,
  leaves: Map<string, unknown>
): void {
  for (const [name, value] of Object.entries(record)) {
    const key = prefix === "" ? name : `${prefix}.${name}`;
    if (isRecord(value) && Object.keys(value).length > 0) {
      collect(value, key, leaves);
    }
    else {
      leaves.set(key, value);
    }
  }
}

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function format(
  value: unknown
): string {
  if (value === undefined) {
    return "unset";
  }
  if (value === null) {
    return "none";
  }

  return typeof value === "string" ? value : JSON.stringify(value);
}
