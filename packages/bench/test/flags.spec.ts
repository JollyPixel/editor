// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { FlagSet } from "../src/flags/FlagSet.ts";
import { Flag } from "../src/index.ts";

// CONSTANTS
const kFlags = new FlagSet({
  rate: Flag.positive(30, "actions per second", "hz"),
  grace: Flag.nonNegative(0, "grace period", "ms"),
  store: Flag.choice(["sqlite", "memory"], "sqlite", "event store")
}).extend({
  profile: Flag.text("dir", "profile directory"),
  ignore: Flag.list("substring", "skip files"),
  json: Flag.toggle("print JSON")
});

describe("FlagSet", () => {
  it("should parse every flag, defaults included, and keep positionals", () => {
    const args = "loop --rate 0.5 --store memory --profile out --ignore a --ignore b --json";

    assert.deepEqual(kFlags.parse([]), {
      help: false,
      values: {
        rate: 30,
        grace: 0,
        store: "sqlite",
        profile: undefined,
        ignore: [],
        json: false
      },
      positionals: []
    });
    assert.deepEqual(kFlags.parse(args.split(" "), { allowPositionals: true }), {
      help: false,
      values: {
        rate: 0.5,
        grace: 0,
        store: "memory",
        profile: "out",
        ignore: ["a", "b"],
        json: true
      },
      positionals: ["loop"]
    });
  });

  it("should reject a value the flag cannot take, naming both", () => {
    for (const [name, expected, rejected] of [
      ["rate", "a positive number", ["0", "-1", "nope", "12abc", "", "Infinity"]],
      ["grace", "a number >= 0", ["-1", "", "nope", "Infinity"]],
      ["store", "one of sqlite, memory", ["redis"]]
    ] as const) {
      for (const raw of rejected) {
        assert.throws(() => kFlags.parse([`--${name}=${raw}`]), {
          name: "BenchmarkError",
          message: `--${name} expects ${expected}, got "${raw}"`
        });
      }
    }
  });

  it("should reject an unknown option or an unexpected positional", () => {
    for (const arg of ["--rates", "loop"]) {
      assert.throws(() => kFlags.parse([arg]), new RegExp(`^BenchmarkError: .*'${arg}'`));
    }
  });

  it("should answer --help before validating the other flags", () => {
    assert.deepEqual(kFlags.parse(["--rate", "0", "--help"]), { help: true });
  });

  it("should describe each flag, its value and its default in order, help last", () => {
    assert.deepEqual(kFlags.usage().split("\n"), [
      "  --rate <hz>              actions per second (default 30)",
      "  --grace <ms>             grace period (default 0)",
      "  --store <name>           event store: sqlite, memory (default sqlite)",
      "  --profile <dir>          profile directory",
      "  --ignore <substring>     skip files",
      "  --json                   print JSON",
      "  --help                   print this message"
    ]);
  });
});
