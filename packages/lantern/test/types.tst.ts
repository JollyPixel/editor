// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import type * as LanternPackage from "#src/index.ts";
import type {
  StepEnter,
  TourStepOptions
} from "#src/index.ts";

test("only Lantern creates runs and seen records", () => {
  expect<"TourRun">().type.not.toBeAssignableTo<keyof typeof LanternPackage>();
  expect<"LanternSeen">().type.not.toBeAssignableTo<keyof typeof LanternPackage>();
});

test("a target is a selector list, not a single selector", () => {
  expect<TourStepOptions["target"]>().type.toBeAssignableFrom<readonly string[]>();
  expect<TourStepOptions["target"]>().type.not.toBeAssignableFrom<string>();
});

test("enter may return its cleanup, now or later", () => {
  expect<StepEnter>().type.toBeAssignableFrom(() => () => undefined);
  expect<StepEnter>().type.toBeAssignableFrom(async() => () => undefined);
  expect<StepEnter>().type.not.toBeAssignableFrom(() => "cleanup");
});
