// Import Third-party Dependencies
import {
  BlocksetDocument,
  VoxelDocument,
  VoxelView,
  type BlocksetDefinition
} from "@jolly-pixel/voxel.renderer";
import type {
  IslandFace,
  PixelDocument
} from "@jolly-pixel/pixel-draw.renderer";
import type { BlocksetRoom } from "@jolly-pixel/asset.voxel-map/client";
import { RoomGrants } from "@jolly-pixel/network/client";
import { FakeRoom } from "@jolly-pixel/network/testing";
import { Emitter } from "@openally/emitt";
import type { AssetRecordData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { EditorMap } from "../../src/map/EditorMap.ts";
import {
  MapBlocksets,
  type BlocksetCatalog
} from "../../src/features/blocksets/MapBlocksets.ts";
import type { OpenedBlockset } from "../../src/viewer/openBlockset.ts";

// CONSTANTS
export const TERRAIN_BLOCKSET = blocksetDefinition("terrain", 1);
export const ROCK_BLOCKSET = blocksetDefinition("rock", 2);
export const MOSS_BLOCKSET = blocksetDefinition("moss", 1);

if (typeof globalThis.requestAnimationFrame !== "function") {
  globalThis.requestAnimationFrame = () => 0;
}

function blocksetDefinition(
  id: string,
  slot: number
) {
  return {
    id,
    slot,
    asset: {
      id: `asset-${id}`,
      kind: "blockset"
    }
  } satisfies BlocksetDefinition;
}

export interface FakePixels extends PixelDocument {
  islandFaces: (() => Iterable<IslandFace>) | null;
}

function makePixels(
  transparent: () => boolean
): FakePixels {
  const canvas = { width: 64, height: 64 };
  const fake = Object.assign(
    new Emitter<Record<string, (...args: unknown[]) => void>>(),
    {
      buffer: { canvas: () => canvas },
      size: () => {
        return { x: 64, y: 64 };
      },
      normalMap: null,
      normals: new Emitter(),
      islandFaces: null as (() => Iterable<IslandFace>) | null,
      useIslandFaces: (faces: () => Iterable<IslandFace>) => {
        fake.islandFaces = faces;

        return () => {
          fake.islandFaces = null;
        };
      },
      invalidateIslands: () => undefined,
      transparency: () => (transparent() ? "cutout" : "opaque")
    }
  );

  return fake as unknown as FakePixels;
}

export function makeView(
  document = new VoxelDocument()
): VoxelView {
  return new VoxelView(document);
}

export class FakeSources {
  readonly opened = new Map<string, OpenedBlockset>();
  readonly pixels = new Map<string, FakePixels>();
  readonly rooms = new Map<string, FakeRoom>();
  readonly released: string[] = [];
  transparent = false;

  open(
    assetId: string
  ): OpenedBlockset {
    const blockset = new BlocksetDocument({
      tileSize: 16,
      blocks: [
        {
          id: 1,
          name: "first",
          shapeId: "cube",
          defaultTexture: { col: 0, row: 0 }
        }
      ]
    });
    const id = assetId.replace("asset-", "");
    const room = new FakeRoom({ clientId: null });
    const pixels = makePixels(() => this.transparent);
    const opened: OpenedBlockset = {
      pixels,
      blockset,
      room: room as unknown as BlocksetRoom,
      ready: Promise.resolve(),
      release: () => {
        this.released.push(assetId);
      }
    };
    this.rooms.set(id, room);
    this.pixels.set(id, pixels);
    this.opened.set(id, opened);

    return opened;
  }
}

export class FakeCatalog extends Emitter<{
  change: () => void;
  rights: () => void;
}> implements BlocksetCatalog {
  list: AssetRecordData[] = [];
  readonly calls: string[] = [];
  readonly #refused = new Set<string>();

  can(
    command: string
  ): boolean {
    return !this.#refused.has(command);
  }

  refuse(
    ...commands: string[]
  ): void {
    for (const command of commands) {
      this.#refused.add(command);
    }
    this.emit("rights");
  }

  records(): Iterable<AssetRecordData> {
    return this.list;
  }

  record(
    assetId: string
  ): AssetRecordData | undefined {
    return this.list.find((record) => record.id === assetId);
  }

  create(
    path: string
  ): Promise<string> {
    this.calls.push(`create ${path}`);

    return Promise.resolve("asset-created");
  }

  rename(
    assetId: string,
    to: string
  ): Promise<void> {
    this.calls.push(`rename ${assetId} ${to}`);

    return Promise.resolve();
  }
}

export function blocksetRecord(
  assetId: string,
  name = assetId.replace("asset-", "")
): AssetRecordData {
  return {
    id: assetId,
    kind: "blockset",
    path: `blocksets/${name}.blockset.json`
  } as AssetRecordData;
}

export function makeCatalog(): FakeCatalog {
  const catalog = new FakeCatalog();
  catalog.list = ["asset-terrain", "asset-rock", "asset-moss"].map(
    (assetId) => blocksetRecord(assetId)
  );

  return catalog;
}

export function setupMapBlocksets(
  definitions: BlocksetDefinition[] = [TERRAIN_BLOCKSET]
) {
  const view = makeView();
  const sources = new FakeSources();
  const catalog = makeCatalog();
  const editorMap = Object.assign(
    new Emitter<Record<string, () => void>>(),
    { ready: true }
  );
  view.document.blocksets.replace(definitions);
  let nextId = 0;
  const blocksets = new MapBlocksets({
    view,
    catalog,
    editorMap: editorMap as unknown as EditorMap,
    access: {
      follow: (room, table) => new RoomGrants(room, table)
    },
    open: (assetId) => sources.open(assetId),
    generateId: () => `generated-${nextId++}`
  });

  function relink(
    next: BlocksetDefinition[]
  ): void {
    view.document.blocksets.replace(next);
    view.document.emit("loaded");
  }

  function localIds(
    blocksetId: string
  ): number[] {
    return Array.from(
      sources.opened.get(blocksetId)?.blockset.blocks ?? [],
      (block) => block.id
    );
  }

  return {
    view,
    document: view.document,
    catalog,
    sources,
    editorMap,
    blocksets,
    relink,
    localIds
  };
}
