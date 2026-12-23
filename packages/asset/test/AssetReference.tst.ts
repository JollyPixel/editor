// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import {
  AssetReference,
  AssetType,
  type AssetReferenceGroup
} from "../src/index.ts";

test("a reference keeps the value type of its AssetType inside a group", () => {
  const assets = {
    dialogue: new AssetReference("intro", new AssetType<string>("text"))
  } satisfies AssetReferenceGroup;

  expect(assets.dialogue).type.toBe<AssetReference<string>>();
  expect(assets.dialogue).type.not.toBeAssignableTo<AssetReference<number>>();
});
