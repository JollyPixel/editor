// Import Node.js Dependencies
import type { TestContext } from "node:test";

export function stubProperty(
  t: TestContext,
  target: object,
  name: PropertyKey,
  value: unknown
): void {
  const original = Object.getOwnPropertyDescriptor(target, name);
  Object.defineProperty(target, name, { configurable: true, value });
  t.after(() => {
    Reflect.deleteProperty(target, name);
    if (original !== undefined) {
      Object.defineProperty(target, name, original);
    }
  });
}
