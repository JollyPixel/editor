// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import path from "node:path";

// Import Third-party Dependencies
import {
  KindPackage,
  ProjectFile,
  ProjectKinds
} from "@jolly-pixel/asset-server/node";
import { ASSET_KINDS } from "@jolly-pixel/asset.voxel-map";

// Import Internal Dependencies
import { EditorPackages } from "#src/editors/node/EditorPackages.ts";
import { Project } from "#src/project/node/Project.ts";
import {
  voxelMapEditor,
  type VoxelMapEditorOptions
} from "#src/testing.ts";

// CONSTANTS
const kPackageRoot = path.join(import.meta.dirname, "..", "..");

export function voxelMapProject(
  root: string,
  dist: string,
  editor: VoxelMapEditorOptions = {}
): Project {
  return new Project(
    new ProjectFile(root, {
      id: randomUUID(),
      version: 1
    }, {
      inMemory: true
    }),
    new EditorPackages([voxelMapEditor(dist, editor)]),
    new ProjectKinds([
      new KindPackage({
        name: "@jolly-pixel/asset.voxel-map",
        kinds: ASSET_KINDS,
        options: {},
        descriptors: ASSET_KINDS.descriptors,
        handlers: ASSET_KINDS.handlers()
      })
    ], Project.resolver(root, {
      fallbacks: [kPackageRoot]
    }))
  );
}
