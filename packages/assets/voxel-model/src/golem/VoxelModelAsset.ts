// Import Node.js Dependencies
import { randomUUID } from "node:crypto";

// Import Third-party Dependencies
import { PIXEL_ART_KIND } from "@jolly-pixel/asset.pixel-art/client";
import type {
  PixelArtAsset,
  PixelRect
} from "@jolly-pixel/asset.pixel-art/golem";
import {
  GolemAsset,
  LockedByPeerError,
  resolveEntry
} from "@jolly-pixel/golem.kit";
import {
  parsePeerProfile,
  type PeerMetadata
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  BlockNode,
  BlockShape,
  BlockTransform,
  BlockNet,
  holdsModelLock,
  linkedTextureId,
  MaterialSurface,
  modelFootprint,
  VOXEL_MODEL_PRESENCE_KEYS,
  type ModelTreeReader,
  type ModelValueRef,
  type SyncedModelDocument,
  type VoxelModelCommand,
  type VoxelModelSnapshot
} from "../network/client.ts";
import type {
  AddBlocksInput,
  AddMaterialsInput,
  ResizeBlocksInput
} from "./ModelSpecs.ts";

export interface AddedEntry {
  id: string;
  name: string;
}

export interface AddedBlock extends AddedEntry {
  /**
   * The bounds of the block's faces on the model's texture, in pixels.
   */
  uv: PixelRect;
  /**
   * `true` when the texture had no free space left, so the faces overlap
   * another block's.
   */
  shared: boolean;
}

export interface ResizedBlock extends AddedEntry {
  /**
   * The bounds of the block's faces on the model's texture, in pixels.
   */
  uv: PixelRect;
}

export class VoxelModelAsset extends GolemAsset<
  VoxelModelCommand,
  SyncedModelDocument
> {
  get tree(): ModelTreeReader {
    return this.synced.document.tree;
  }

  read(): VoxelModelSnapshot {
    return this.tree.toJSON();
  }

  async addBlocks(
    input: AddBlocksInput
  ): Promise<AddedBlock[]> {
    const { parent = null } = input;
    const parentId = parent === null ?
      null :
      resolveEntry("node", parent, this.tree.nodes.values()).id;
    const blocks = input.blocks.map((spec) => {
      const shape = spec.shape ?? BlockShape.box;

      return {
        name: spec.name,
        shape,
        transform: BlockTransform.centered(shape, spec.transform),
        ...spec.material === undefined ?
          {} :
          { materialId: this.#material(spec.material) }
      };
    });
    const texture = await this.#texture();
    const size = texture.pixels.size;
    const { textureSize, nets } = BlockNet.place(
      blocks.map(({ shape }) => shape),
      BlockNet.spaceAround(size, this.tree.nodes.blocks()),
      texture.pixels.maxSize
    );
    const added: AddedBlock[] = [];
    const commands = blocks.map(({ shape, ...block }, index): VoxelModelCommand => {
      const id = randomUUID();
      const { uv, bounds, shared } = nets[index];
      added.push({
        id,
        name: block.name,
        uv: bounds,
        shared
      });

      return {
        action: "node-added",
        node: BlockNode.create({
          id,
          parentId,
          uv,
          shape,
          ...block
        })
      };
    });
    this.guard(commands);
    if (textureSize.x !== size.x || textureSize.y !== size.y) {
      await texture.pixels.resize(textureSize);
      await texture.settled();
    }
    await this.applyInBatches(commands);

    return added;
  }

  async resizeBlocks(
    input: ResizeBlocksInput
  ): Promise<ResizedBlock[]> {
    const textureSize = (await this.#texture()).pixels.size;
    const pending = new Map(Array.from(this.tree.nodes.blocks(), (block) => [block.id, block]));
    const resized: ResizedBlock[] = [];
    const commands: VoxelModelCommand[] = [];
    for (const { block: nameOrId, size } of input.blocks) {
      const block = resolveEntry("block", nameOrId, pending.values());
      const { id } = block;
      const uv = BlockNet.resized(
        block.uv,
        block.transform.size,
        size,
        BlockNet.spaceAround(textureSize, pending.values(), id)
      );
      const transform = BlockTransform.resized(block.transform, block.shape, size, block.flipAxes);
      pending.set(id, { ...block, transform, uv });
      commands.push({
        action: "node-transformed",
        id,
        transform,
        ...uv === block.uv ? {} : { uv }
      });
      resized.push({
        id,
        name: block.name,
        uv: BlockNet.bounds(uv)
      });
    }
    this.guard(commands);
    await this.applyInBatches(commands);

    return resized;
  }

  async addMaterials(
    input: AddMaterialsInput
  ): Promise<AddedEntry[]> {
    const added: AddedEntry[] = [];
    const commands = input.materials.map((spec): VoxelModelCommand => {
      const id = randomUUID();
      added.push({
        id,
        name: spec.name
      });

      return {
        action: "material-added",
        material: {
          kind: "material",
          id,
          parentId: null,
          name: spec.name,
          surface: MaterialSurface.create(spec.surface)
        }
      };
    });
    await this.applyInBatches(commands);

    return added;
  }

  protected focus(
    commands: readonly VoxelModelCommand[]
  ): PeerMetadata | null {
    for (const command of commands.toReversed()) {
      const nodeId = modelFootprint(command).node;
      if (nodeId !== null && this.tree.nodes.block(nodeId) !== undefined) {
        return { [VOXEL_MODEL_PRESENCE_KEYS.block]: nodeId };
      }
    }

    return null;
  }

  protected override guard(
    commands: readonly VoxelModelCommand[]
  ): void {
    const refs = commands.flatMap((command) => modelFootprint(command).conflicts);
    if (refs.length === 0) {
      return;
    }

    for (const peer of this.peers()) {
      const locked = refs.find((ref) => holdsModelLock(peer.presence, ref));
      if (locked !== undefined) {
        throw new LockedByPeerError(
          parsePeerProfile(peer.profile).username,
          lockLabel(locked)
        );
      }
    }
  }

  #texture(): Promise<PixelArtAsset> {
    return this.studio.open(
      linkedTextureId(this.studio.catalog.dependencies, this.id),
      PIXEL_ART_KIND
    );
  }

  #material(
    nameOrId: string
  ): string {
    const materials = [...this.tree.materials.values()]
      .filter(({ kind }) => kind === "material");

    return resolveEntry("material", nameOrId, materials).id;
  }
}

function lockLabel(
  ref: ModelValueRef
): string {
  switch (ref.kind) {
    case "material-name":
      return `the name of material ${JSON.stringify(ref.id)}`;
    case "material-surface":
      return `the ${ref.field} of material ${JSON.stringify(ref.id)}`;
    case "reference-image":
      return "the reference image";
    default:
      return `the ${ref.kind} of block ${JSON.stringify(ref.id)}`;
  }
}
