// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  after,
  before,
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { findCheckConfigs } from "../../typecheck/findCheckConfigs.ts";

// CONSTANTS
const kRoot = fs.mkdtempSync(path.join(os.tmpdir(), "check-configs-"));
const kConfigs: Record<string, string | string[]> = {
  "tsconfig/test.json": "./check.json",
  "tsconfig.json": "./tsconfig/check.json",
  "docs/tsconfig.json": "../tsconfig/check.json",
  "packages/ui/tsconfig.json": "../../tsconfig/lib.json",
  "packages/ui/test/tsconfig.json": ["../tsconfig.json", "../../../tsconfig/test.json"],
  "packages/ui/bench/tsconfig.json": "@scope/config",
  "packages/ui/dist/tsconfig.json": "../../../tsconfig/check.json",
  "packages/kit/tsconfig.json": "../../tsconfig/lib.json"
};

function find(
  directory?: string
): string[] {
  return findCheckConfigs(kRoot, directory === undefined ? undefined : path.join(kRoot, directory))
    .map((config) => path.relative(kRoot, config).split(path.sep).join("/"));
}

describe("findCheckConfigs", () => {
  before(() => {
    fs.mkdirSync(path.join(kRoot, "tsconfig"));
    for (const file of ["check.json", "lib.json"]) {
      fs.writeFileSync(path.join(kRoot, "tsconfig", file), "{}");
    }
    for (const [file, parents] of Object.entries(kConfigs)) {
      fs.mkdirSync(path.dirname(path.join(kRoot, file)), { recursive: true });
      fs.writeFileSync(path.join(kRoot, file), JSON.stringify({ extends: parents }));
    }
  });

  after(() => {
    fs.rmSync(kRoot, { recursive: true });
  });

  it("finds the check configs, and any config no nested check config covers", () => {
    assert.deepEqual(find(), [
      "packages/kit/tsconfig.json",
      "packages/ui/bench/tsconfig.json",
      "packages/ui/test/tsconfig.json",
      "tsconfig.json"
    ]);
  });

  it("searches one folder, including the docs the root search leaves out", () => {
    assert.deepEqual(find("packages/kit"), ["packages/kit/tsconfig.json"]);
    assert.deepEqual(find("docs"), ["docs/tsconfig.json"]);
  });
});
