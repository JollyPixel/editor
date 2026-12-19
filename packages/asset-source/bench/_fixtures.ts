// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// Import Internal Dependencies
import { FilesystemAssetSource } from "../src/node.ts";

// CONSTANTS
export const ASSET_BYTES = 4_096;
export const EMPTY_FOLDER = "empty";

const kFolders = 20;
const kSubFolders = 10;
const kFilesPerFolder = 10;
const kEmptyFolders = 20;

export function assetPaths(): string[] {
  const paths: string[] = [];
  for (let folder = 0; folder < kFolders; folder++) {
    for (let sub = 0; sub < kSubFolders; sub++) {
      for (let file = 0; file < kFilesPerFolder; file++) {
        paths.push(`folder${folder}/sub${sub}/asset${file}.json`);
      }
    }
  }

  return paths;
}

export function cycle<T>(
  values: readonly T[]
): () => T {
  let index = 0;

  return () => {
    index = (index + 1) % values.length;

    return values[index];
  };
}

export interface BenchWorkspace {
  readonly source: FilesystemAssetSource;
  createEmptyFolders(): Promise<void>;
  dispose(): Promise<void>;
}

export async function benchWorkspace(
  paths: readonly string[]
): Promise<BenchWorkspace> {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), "asset-source-bench-"))
  );
  const data = new Uint8Array(ASSET_BYTES);
  for (const assetPath of paths) {
    const absolute = path.join(root, assetPath);
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, data);
  }

  return {
    source: new FilesystemAssetSource(root),
    async createEmptyFolders() {
      for (let folder = 0; folder < kEmptyFolders; folder++) {
        await fs.mkdir(
          path.join(root, EMPTY_FOLDER, `folder${folder}`, "nested"),
          { recursive: true }
        );
      }
    },
    async dispose() {
      await fs.rm(root, {
        recursive: true,
        force: true
      });
    }
  };
}
