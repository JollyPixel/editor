// Import Node.js Dependencies
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Import Internal Dependencies
import { ROOT_DIR } from "./root.ts";

export interface EditorManifest {
  preferences?: string;
}

export interface JollyPixelManifest {
  editor?: EditorManifest;
}

export interface PackageManifest {
  name: string;
  description?: string;
  private?: boolean;
  main?: string;
  types?: string;
  exports?: Record<string, unknown>;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  jollypixel?: JollyPixelManifest;
}

interface ListedProject {
  path: string;
}

export class WorkspaceProject {
  static all(): WorkspaceProject[] {
    const output = execSync("pnpm -r ls --depth -1 --json", {
      cwd: ROOT_DIR,
      encoding: "utf8"
    });
    const listed: ListedProject[] = JSON.parse(output);

    return listed
      .map((project) => path.resolve(project.path))
      .filter((directory) => directory !== path.resolve(ROOT_DIR))
      .map((directory) => new WorkspaceProject(
        directory,
        JSON.parse(fs.readFileSync(path.join(directory, "package.json"), "utf8"))
      ))
      .sort((left, right) => left.manifest.name.localeCompare(right.manifest.name));
  }

  readonly directory: string;
  readonly manifest: PackageManifest;
  readonly relativePath: string;

  constructor(
    directory: string,
    manifest: PackageManifest
  ) {
    this.directory = directory;
    this.manifest = manifest;
    this.relativePath = path.relative(ROOT_DIR, directory).split(path.sep).join("/");
  }

  get dependencyNames(): string[] {
    return Object.keys({
      ...this.manifest.dependencies,
      ...this.manifest.devDependencies
    });
  }
}
