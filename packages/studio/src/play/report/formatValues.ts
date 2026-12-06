// CONSTANTS
const kMaxLength = 10_000;
const kEllipsis = "…";

export function formatValues(
  values: readonly unknown[]
): string {
  const text = values.map(formatValue).join(" ");

  return text.length > kMaxLength ?
    `${text.slice(0, kMaxLength)}${kEllipsis}` :
    text;
}

function formatValue(
  value: unknown
): string {
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof Error) {
    return `${value.name}: ${value.message}`;
  }
  if (typeof value === "function") {
    return `[Function ${value.name || "anonymous"}]`;
  }
  if (typeof value !== "object" || value === null) {
    return String(value);
  }

  try {
    return JSON.stringify(value, circularReplacer()) ?? String(value);
  }
  catch {
    return String(value);
  }
}

function circularReplacer(): (key: string, value: unknown) => unknown {
  const seen = new WeakSet<object>();

  return (_key, value) => {
    if (typeof value === "bigint") {
      return `${value}n`;
    }
    if (typeof value === "function") {
      return `[Function ${value.name || "anonymous"}]`;
    }
    if (value instanceof Error) {
      return `${value.name}: ${value.message}`;
    }
    if (typeof value !== "object" || value === null) {
      return value;
    }
    if (seen.has(value)) {
      return "[Circular]";
    }
    seen.add(value);
    if (value instanceof Map) {
      return Object.fromEntries(value);
    }
    if (value instanceof Set) {
      return [...value];
    }

    return value;
  };
}
