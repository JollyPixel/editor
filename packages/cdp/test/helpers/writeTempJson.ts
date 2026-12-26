// Import Node.js Dependencies
import {
  mkdtempSync,
  rmSync,
  rmdirSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";

export function writeTempJson(
  t: TestContext,
  name: string,
  value: unknown
): string {
  const dir = mkdtempSync(path.join(tmpdir(), "cdp-"));
  const file = path.join(dir, name);
  writeFileSync(file, JSON.stringify(value));
  t.after(() => {
    rmSync(file);
    rmdirSync(dir);
  });

  return file;
}
