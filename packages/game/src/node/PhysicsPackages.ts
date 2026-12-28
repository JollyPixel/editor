// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

// Import Third-party Dependencies
import { PackageResolver } from "@jolly-pixel/asset-server/node";
import * as z from "zod";

// Import Internal Dependencies
import { PhysicsPackageError } from "../errors/PhysicsPackageError.ts";
import type { PhysicsModules } from "../play/PhysicsModules.ts";
import {
  isBuiltInPhysics,
  type PhysicsPackage
} from "../settings/GameSettings.ts";

// CONSTANTS
const kManifestFile = "package.json";
const kProjectSchema = z.object({
  dependencies: z.record(z.string(), z.unknown())
});
const kPackageSchema = z.object({
  jollypixel: z.object({
    physics: z.object({
      module: z.string().min(1),
      label: z.string().trim().min(1)
    }).optional()
  }).optional()
});

interface InstalledPackage extends PhysicsPackage {
  directory: string;
  module: string;
}

export class PhysicsPackages implements PhysicsModules {
  #resolver: PackageResolver;

  constructor(
    root: string
  ) {
    this.#resolver = new PackageResolver(root);
  }

  list(): PhysicsPackage[] {
    const packages: PhysicsPackage[] = [];
    for (const dependency of this.#dependencies()) {
      try {
        const installed = this.#find(dependency);
        if (installed !== null) {
          packages.push({
            name: installed.name,
            label: installed.label
          });
        }
      }
      catch (error) {
        if (!(error instanceof PhysicsPackageError)) {
          throw error;
        }
      }
    }

    return packages;
  }

  async module(
    name: string
  ): Promise<Uint8Array> {
    const installed = this.#find(name);
    if (installed === null) {
      throw new PhysicsPackageError(
        `the project has no physics engine "${name}" installed`
      );
    }

    const directory = await fs.promises.realpath(installed.directory);
    let file: string;
    try {
      file = await fs.promises.realpath(
        path.resolve(directory, installed.module)
      );
    }
    catch (error) {
      throw new PhysicsPackageError(
        `the physics engine "${name}" has no file "${installed.module}"`,
        { cause: error }
      );
    }
    if (!isInside(directory, file)) {
      throw new PhysicsPackageError(
        `the physics engine "${name}" names a module outside its package`
      );
    }

    return fs.promises.readFile(file);
  }

  #dependencies(): string[] {
    try {
      const { dependencies } = kProjectSchema.parse(
        readManifest(this.#resolver.root)
      );

      return Object.keys(dependencies);
    }
    catch {
      return [];
    }
  }

  #find(
    name: string
  ): InstalledPackage | null {
    const directory = isBuiltInPhysics(name) ? null : this.#locate(name);
    if (directory === null) {
      return null;
    }

    try {
      const { jollypixel } = kPackageSchema.parse(readManifest(directory));

      return jollypixel?.physics === undefined ?
        null :
        {
          name,
          directory,
          ...jollypixel.physics
        };
    }
    catch (error) {
      const reason = error instanceof z.ZodError ?
        z.prettifyError(error) :
        String(error);

      throw new PhysicsPackageError(
        `the physics engine "${name}" has an invalid ${kManifestFile}: ${reason}`,
        { cause: error }
      );
    }
  }

  #locate(
    name: string
  ): string | null {
    try {
      return this.#resolver.locate(name);
    }
    catch {
      return null;
    }
  }
}

function readManifest(
  directory: string
): unknown {
  return JSON.parse(
    fs.readFileSync(path.join(directory, kManifestFile), "utf8")
  );
}

function isInside(
  directory: string,
  file: string
): boolean {
  const relative = path.relative(directory, file);

  return relative !== "" &&
    relative.split(path.sep)[0] !== ".." &&
    !path.isAbsolute(relative);
}
