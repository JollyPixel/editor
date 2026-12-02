// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

// Import Third-party Dependencies
import {
  expect,
  type Page
} from "@playwright/test";
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";
import type { ElectronSession } from "@jolly-pixel/e2e";
import { ProjectList } from "@jolly-pixel/server/node";
import { STUDIO_PROJECT_FILE } from "@jolly-pixel/studio/node/projectTemplate.ts";

// CONSTANTS
const kProductName = "JollyPixel";
const kOut = path.join(import.meta.dirname, "..", "..", "out");
const kServerStartMs = 30_000;
const kPassword = "correct horse battery staple";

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

export async function openLocalStudio(
  session: ElectronSession
): Promise<Page> {
  const connections = await session.window((page) => page.url().startsWith("file:"));
  const localServer = connections.getByRole("region", { name: "Local server" });

  await localServer.getByRole("button", { name: "Start" }).click();
  await expect(localServer.getByRole("status")).toHaveText("Running", { timeout: kServerStartMs });
  const ownerForm = connections.getByRole("form", { name: "Create the owner" });
  await ownerForm.getByLabel("Username").fill("owner");
  await ownerForm.getByLabel("Password", { exact: true }).fill(kPassword);
  await ownerForm.getByLabel("Confirm password").fill(kPassword);
  await ownerForm.getByRole("button", { name: "Create owner" }).click();
  await expect(ownerForm).toBeHidden();
  await localServer.getByRole("button", { name: "Open" }).click();

  return session.window((page) => page.url().startsWith("http://127.0.0.1:"));
}
