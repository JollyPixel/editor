// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export class TempFolder implements AsyncDisposable {
  static async create(): Promise<TempFolder> {
    return new TempFolder(
      await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "jolly-game-")))
    );
  }

  readonly path: string;

  constructor(
    folder: string
  ) {
    this.path = folder;
  }

  async write(
    name: string,
    content: unknown
  ): Promise<string> {
    const file = path.join(this.path, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(
      file,
      typeof content === "string" || content instanceof Uint8Array ?
        content :
        JSON.stringify(content)
    );

    return file;
  }

  async installPhysics(
    name: string,
    physics: unknown,
    code = "export {};"
  ): Promise<void> {
    const directory = path.join("node_modules", name);
    await this.write(path.join(directory, "package.json"), {
      name,
      jollypixel: { physics }
    });
    await this.write(path.join(directory, "dist", "backend.js"), code);
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await fs.rm(this.path, {
      recursive: true,
      force: true,
      maxRetries: 3
    });
  }
}
