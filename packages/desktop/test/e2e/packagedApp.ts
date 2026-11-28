// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";
import { ProjectList } from "@jolly-pixel/server/node";
import { STUDIO_PROJECT_FILE } from "@jolly-pixel/studio/node/projectTemplate.ts";

// CONSTANTS
const kProductName = "JollyPixel";
const kOut = path.join(import.meta.dirname, "..", "..", "out");

export function packagedApp(): string {
  const folder = path.join(kOut, `${kProductName}-${process.platform}-${process.arch}`);
  switch (process.platform) {
    case "win32":
      return path.join(folder, `${kProductName}.exe`);
    case "darwin":
      return path.join(folder, `${kProductName}.app`, "Contents", "MacOS", kProductName);
    default:
      return path.join(folder, kProductName);
  }
}

export async function seedProject(
  userData: string,
  slug: string,
  files: Record<string, string>
): Promise<void> {
  const projects = new ProjectList({
    file: path.join(userData, "server", "projects.json"),
    folder: path.join(userData, "projects")
  });
  await projects.create(slug, async(root) => {
    const projectFile = path.join(root, PROJECT_FILE_PATH);
    await fs.mkdir(path.dirname(projectFile), { recursive: true });
    await fs.writeFile(projectFile, JSON.stringify({
      ...STUDIO_PROJECT_FILE,
      id: crypto.randomUUID()
    }));
    for (const [name, content] of Object.entries(files)) {
      await fs.writeFile(path.join(root, name), content);
    }
  });
}
