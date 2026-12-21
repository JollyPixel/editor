// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import type { FacadeBinding } from "../../src/facade/Binding.ts";
import type { FacadeFolder } from "../../src/facade/Folder.ts";

interface Settings {
  width: number;
  shape: "arrow" | "cube";
}

declare const folder: FacadeFolder;
declare const settings: Settings;

test("addBindings returns one builder per listed key", () => {
  const bindings = folder.addBindings(settings, { width: { min: 0 } });

  expect(bindings.width).type.toBe<FacadeBinding<Settings, "width">>();
  expect<keyof typeof bindings>().type.toBe<"width">();
});

test("addBindings checks keys and option values", () => {
  expect(folder.addBindings).type.toBeCallableWith(settings, {
    shape: { options: { Arrow: "arrow" as const } }
  });
  expect(folder.addBindings).type.not.toBeCallableWith(settings, { depth: {} });
  expect(folder.addBindings).type.not.toBeCallableWith(settings, {
    shape: { options: { Ball: "ball" } }
  });
});
