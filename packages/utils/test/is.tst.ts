// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import { is } from "../src/index.ts";

declare const value: unknown;

test("member narrows to the literals of an inline list", () => {
  if (is.member(value, ["a", "b"])) {
    expect(value).type.toBe<"a" | "b">();
  }
});

test("plainObject narrows unknown to a string-keyed record", () => {
  if (is.plainObject(value)) {
    expect(value).type.toBe<Record<string, unknown>>();
  }
});
