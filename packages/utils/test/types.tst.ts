// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import type {
  DeepReadonly,
  DistributiveOmit,
  WritableKey
} from "../src/index.ts";

interface Move {
  requestId: string;
  x: number;
}

interface Rename {
  requestId: string;
  name: string;
}

interface Brush {
  readonly id: string;
  size: number;
  get area(): number;
  get mode(): string;
  set mode(mode: string);
}

test("DistributiveOmit omits the key from each union member", () => {
  expect<DistributiveOmit<Move | Rename, "requestId">>().type.toBe<
    Omit<Move, "requestId"> | Omit<Rename, "requestId">
  >();
});

test("DeepReadonly reaches arrays and tuples but not bytes and functions", () => {
  expect<DeepReadonly<{
    tags: { name: string; }[];
    bytes: Uint8Array;
    range: [number, number];
    onChange: (value: number) => void;
  }>>().type.toBe<{
    readonly tags: readonly { readonly name: string; }[];
    readonly bytes: Uint8Array;
    readonly range: readonly [number, number];
    readonly onChange: (value: number) => void;
  }>();
});

test("WritableKey leaves out readonly properties and getters without a setter", () => {
  expect<WritableKey<Brush>>().type.toBe<"size" | "mode">();
});
