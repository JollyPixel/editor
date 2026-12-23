// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export interface TempDirectory extends AsyncDisposable {
  readonly root: string;
  path(...segments: string[]): string;
  read(file: string): Promise<string>;
  write(file: string, content: string): Promise<void>;
}

export async function tempDirectory(): Promise<TempDirectory> {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "jolly-asset-server-")
  );

  return {
    root,
    path: (...segments) => path.join(root, ...segments),
    read: (file) => fs.readFile(path.join(root, file), "utf8"),
    async write(file, content) {
      const target = path.join(root, file);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, content);
    },
    async [Symbol.asyncDispose]() {
      await fs.rm(root, { recursive: true, force: true });
    }
  };
}
