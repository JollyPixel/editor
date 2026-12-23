// Import Node.js Dependencies
import type { TestContext } from "node:test";

// CONSTANTS
const kDescriptors = Object.getOwnPropertyDescriptors(globalThis);

export function stubGlobal<TValue extends object>(
  t: TestContext,
  name: "document" | "navigator" | "window",
  value: TValue
): TValue {
  const original = kDescriptors[name];
  Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => {
    Reflect.deleteProperty(globalThis, name);
    if (original !== undefined) {
      Object.defineProperty(globalThis, name, original);
    }
  });

  return value;
}

export function stubKeyboardLayout(
  t: TestContext,
  entries: Array<[string, string]>
): void {
  stubGlobal(t, "navigator", {
    keyboard: {
      getLayoutMap: async() => new Map(entries)
    }
  });
}

export function mockPlatform(
  t: TestContext,
  platform: string
): void {
  stubGlobal(t, "navigator", { platform });
}
