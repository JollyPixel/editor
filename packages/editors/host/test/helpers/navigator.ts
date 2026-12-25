// Import Node.js Dependencies
import { after, before } from "node:test";

// Import Internal Dependencies
import { stubProperty } from "./stub.ts";

export function withoutWebNavigator(): void {
  let restore: () => void;

  before(() => {
    restore = stubProperty(globalThis, "navigator", {});
  });
  after(() => restore());
}
