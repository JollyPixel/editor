// Import Third-party Dependencies
import { expect, test } from "tstyche";

// Import Internal Dependencies
import {
  BlockSurface,
  type BlockDefinition
} from "../../../src/index.ts";

test("block definitions reject the legacy transparent flag and loose textures", () => {
  expect<keyof BlockDefinition>().type.not.toBeAssignableFrom<"transparent">();
  expect(BlockSurface).type.not.toBeConstructableWith({ transparent: true });
  expect<NonNullable<BlockDefinition["faceTextures"]>>().type.not.toBeAssignableFrom({
    top: "grass"
  });
});
