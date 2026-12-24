// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import {
  definePreferences,
  type PreferenceValues
} from "#src/index.ts";
import { VIEW } from "./helpers/scopes.ts";

test("values take the type of their field", () => {
  expect<PreferenceValues<typeof VIEW.fields>>().type.toBe<{
    readonly grid: boolean;
    readonly lighting: "day" | "night";
    readonly undo: readonly string[];
    readonly speed: number;
    readonly background: string | null;
    readonly copy: readonly string[];
    readonly forward: readonly string[];
    readonly tabs: Readonly<Record<string, string>>;
  }>();
});

test("an enum default must be one of its options", () => {
  const { lighting } = VIEW.fields;

  expect(definePreferences).type.toBeCallableWith({
    name: "view",
    label: "View",
    fields: {
      lighting: { ...lighting, default: "night" }
    }
  });
  expect(definePreferences).type.not.toBeCallableWith({
    name: "view",
    label: "View",
    fields: {
      lighting: { ...lighting, default: "dusk" }
    }
  });
});
