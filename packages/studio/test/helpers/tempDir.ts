// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export class TempDir implements AsyncDisposable {
  static async create(
    files: Record<string, string> = {}
  ): Promise<TempDir> {
    const dir = new TempDir(await fs.mkdtemp(path.join(os.tmpdir(), "studio-")));
    for (const [file, text] of Object.entries(files)) {
      await dir.write(file, text);
    }

    return dir;
  }

  readonly root: string;

  constructor(
    root: string
  ) {
    this.root = root;
  }

  path(
    ...segments: string[]
  ): string {
    return path.join(this.root, ...segments);
  }

  read(
    file: string
  ): Promise<string> {
    return fs.readFile(this.path(file), "utf8");
  }

  async write(
    file: string,
    text: string
  ): Promise<string> {
    const target = this.path(file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, text);

    return target;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await fs.rm(this.root, {
      recursive: true,
      force: true,
      maxRetries: 3
    });
  }
}
