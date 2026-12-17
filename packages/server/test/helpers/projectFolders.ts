// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  createTempDir,
  removeTempDir
} from "./tempDir.ts";

export class ProjectFolders {
  #created: string[] = [];

  async create(
    ids: Record<string, string>
  ): Promise<string> {
    const folder = await createTempDir("project-folders-");
    this.#created.push(folder);
    for (const [slug, id] of Object.entries(ids)) {
      const file = path.join(folder, slug, PROJECT_FILE_PATH);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify({
        version: 1,
        id
      }));
    }

    return folder;
  }

  async remove(): Promise<void> {
    await Promise.all(this.#created.map((folder) => removeTempDir(folder)));
  }
}
