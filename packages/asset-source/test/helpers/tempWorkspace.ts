// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";

export async function tempWorkspace(
  t: TestContext
): Promise<string> {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "jolly-asset-source-")
  );
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  return root;
}
