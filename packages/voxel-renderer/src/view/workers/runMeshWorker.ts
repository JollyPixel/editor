// Import Internal Dependencies
import { BlockRegistry } from "../../document/blocks/BlockRegistry.ts";
import { BlockShapeRegistry } from "../../document/blocks/shape/BlockShapeRegistry.ts";
import { BlendGroupList } from "../../document/materials/BlendGroupList.ts";
import type { VoxelLogger } from "../../VoxelLogger.ts";
import { VoxelMeshBuilder } from "../meshing/VoxelMeshBuilder.ts";
import { FaceTemplateTable } from "../meshing/pulling/FaceTemplateTable.ts";
import { FaceRegionTable } from "../meshing/pulling/FaceRegionTable.ts";
import { DefinedShape } from "./DefinedShape.ts";
import { DefinedBlocksets } from "./DefinedBlocksets.ts";
import type { MeshDefinitions } from "./MeshDefinitions.ts";
import type {
  MeshBuildRequest,
  MeshWorkerGeometry,
  MeshWorkerScope
} from "./protocol.ts";
import {
  membersIn,
  SharedVoxelWorld
} from "./SharedVoxelWorld.ts";
import { CoarseMeshers } from "../meshing/coarse/CoarseMeshers.ts";

interface WorkerMeshers {
  builder: VoxelMeshBuilder;
  coarse: CoarseMeshers;
}

export function runMeshWorker(
  scope: MeshWorkerScope
): void {
  const world = new SharedVoxelWorld();
  const logger = forwardingLogger(scope);
  let meshers: WorkerMeshers | null = null;

  scope.addEventListener("message", ({ data: request }) => {
    if (request.type === "definitions") {
      const builder = createBuilder(request.definitions, world, logger);
      meshers = {
        builder,
        coarse: new CoarseMeshers(world, builder)
      };

      return;
    }

    try {
      if (meshers === null) {
        throw new Error("Mesh worker received a build before its definitions.");
      }
      build(scope, meshers, world, request);
    }
    catch (error) {
      scope.postMessage({
        type: "failed",
        id: request.id,
        message: error instanceof Error ? error.message : String(error)
      });
    }
  });
}

function build(
  scope: MeshWorkerScope,
  meshers: WorkerMeshers,
  world: SharedVoxelWorld,
  request: MeshBuildRequest
): void {
  const { builder } = meshers;
  const knownTemplates = builder.faceTemplates.count;
  builder.ambientOcclusion = request.ambientOcclusion;
  world.load(request);
  const mesher = request.level === 0 ?
    { world, builder } :
    meshers.coarse.prepare(request.level);
  const members = membersIn(mesher.world, request.members);

  const geometries: MeshWorkerGeometry[] = [];
  const transfer: ArrayBuffer[] = [];
  for (const [key, data] of mesher.builder.buildChunkMeshData(members)) {
    const { alphaMode, side, alphaCutoff, materialGroup } = key.surface;
    geometries.push({
      blocksetId: key.blocksetId,
      surface: {
        alphaMode,
        side,
        alphaCutoff,
        materialGroup
      },
      blended: key.blended,
      data
    });
    transfer.push(data.words.buffer);
    if (data.blendPalette !== undefined) {
      transfer.push(data.blendPalette.buffer);
    }
  }

  scope.postMessage(
    {
      type: "built",
      id: request.id,
      geometries,
      stats: mesher.builder.stats.toJSON(),
      templates: builder.faceTemplates.templatesSince(knownTemplates)
    },
    { transfer }
  );
}

function createBuilder(
  definitions: MeshDefinitions,
  world: SharedVoxelWorld,
  logger: VoxelLogger
): VoxelMeshBuilder {
  return new VoxelMeshBuilder({
    world,
    blockRegistry: new BlockRegistry(definitions.blocks),
    shapeRegistry: new BlockShapeRegistry().registerMany(
      definitions.shapes.map((shape) => new DefinedShape(shape))
    ),
    atlases: new DefinedBlocksets(definitions.blocksets),
    blendGroups: new BlendGroupList(definitions.blendGroups),
    alphaTest: definitions.alphaTest,
    faceTemplates: new FaceTemplateTable(
      new FaceRegionTable(definitions.regions)
    ),
    logger
  });
}

function forwardingLogger(
  scope: MeshWorkerScope
): VoxelLogger {
  const logger: VoxelLogger = {
    child() {
      return logger;
    },
    debug() {
      return;
    },
    warn(message, meta) {
      scope.postMessage({ type: "log", level: "warn", message, meta });
    },
    error(message, meta) {
      scope.postMessage({ type: "log", level: "error", message, meta });
    }
  };

  return logger;
}
