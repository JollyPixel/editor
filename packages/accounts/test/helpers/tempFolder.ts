// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";

export async function tempFolder(
  t: TestContext
): Promise<string> {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "accounts-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));

  return folder;
}
