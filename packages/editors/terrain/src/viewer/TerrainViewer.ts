// Import Third-party Dependencies
import {
  terrainDocumentKind,
  TerrainPreview,
  type TerrainDocument
} from "@jolly-pixel/asset.terrain/client";
import { focusPointsOfInterest } from "@jolly-pixel/asset.terrain/runtime";
import type {
  AssetOpener,
  AssetLease
} from "@jolly-pixel/asset-server/client";
import {
  TEXTURE_DOCUMENT_KIND,
  type SceneViewerHold,
  type SharedSceneViewer
} from "@jolly-pixel/asset.scene/contract";
import {
  ChunkRect,
  MATERIAL_MAPS,
  type ChunkCoord,
  type TerrainChanges,
  type TerrainReader,
  type TerrainView
} from "@jolly-pixel/terrain.renderer";
import type { OpenTerrain } from "@jolly-pixel/terrain.renderer/engine";

// Import Internal Dependencies
import {
  TextureLeases,
  type TextureLease
} from "../features/materials/model/TextureLeases.ts";
import { MaterialTextures } from "../features/materials/rendering/MaterialTextures.ts";

// CONSTANTS
export const TERRAIN_DOCUMENT_KIND = terrainDocumentKind();

export interface TerrainViewerOptions {
  assets: AssetOpener;
  terrainId: string;
}

export class TerrainViewer implements SharedSceneViewer {
  static readonly kinds = [
    TERRAIN_DOCUMENT_KIND,
    TEXTURE_DOCUMENT_KIND
  ] as const;

  readonly document: TerrainDocument;
  readonly preview: TerrainPreview;
  readonly textures: TextureLeases;

  #lease: AssetLease<TerrainDocument>;
  #attached = new Set<OpenTerrain>();
  #ready: Promise<void> | null = null;
  #preloaded: TextureLease[] = [];

  constructor(
    options: TerrainViewerOptions
  ) {
    const { assets, terrainId } = options;

    this.#lease = assets.open(TERRAIN_DOCUMENT_KIND, terrainId);
    this.document = this.#lease.document;
    this.preview = new TerrainPreview(this.document);
    this.textures = new TextureLeases(
      (assetId) => assets.open(TEXTURE_DOCUMENT_KIND, assetId)
    );
  }

  get ready(): Promise<void> {
    this.#ready ??= this.#preload();

    return this.#ready;
  }

  open(
    hold: SceneViewerHold
  ): OpenTerrain {
    return new ViewedTerrain(this, this.#attached, hold);
  }

  release(): void {
    for (const lease of this.#preloaded.splice(0)) {
      lease.release();
    }
    this.preview.dispose();
    this.#lease.release();
  }

  async #preload(): Promise<void> {
    await this.#lease.ready;
    const { stream, terrain, materials } = this.document;
    const coords = [...terrain.overview.coords()];
    if (coords.length > 0) {
      stream.follow(ChunkRect.around(coords).centre);
      const chunks = stream.read([...stream.subscribed()]);
      let chunk = await chunks.next();
      while (chunk.done !== true) {
        chunk = await chunks.next();
      }
    }
    for (const material of materials.materials()) {
      for (const map of MATERIAL_MAPS) {
        const image = material[map];
        if (image !== null) {
          this.#preloaded.push(this.textures.hold(image.id, () => undefined));
        }
      }
    }
    await Promise.allSettled(this.#preloaded.map(({ ready }) => ready));
  }
}

class ViewedTerrain implements OpenTerrain {
  #viewer: TerrainViewer;
  #attached: Set<OpenTerrain>;
  #hold: SceneViewerHold;
  #textures: MaterialTextures | null = null;

  constructor(
    viewer: TerrainViewer,
    attached: Set<OpenTerrain>,
    hold: SceneViewerHold
  ) {
    this.#viewer = viewer;
    this.#attached = attached;
    this.#hold = hold;
  }

  get terrain(): TerrainReader {
    return this.#viewer.preview.terrain;
  }

  get changes(): TerrainChanges {
    return this.#viewer.preview;
  }

  get decoding(): boolean {
    return this.#textures?.decoding ?? false;
  }

  follow(
    chunk: ChunkCoord
  ): void {
    const [leader] = this.#attached;
    if (leader === this) {
      this.#viewer.document.stream.follow(chunk);
    }
  }

  attach(
    view: TerrainView
  ): () => void {
    const { document, textures: leases } = this.#viewer;
    const unfocus = focusPointsOfInterest(document, view);
    const textures = new MaterialTextures({
      document,
      view,
      leases,
      failed: (assetId, error) => console.warn(`[terrain] Texture ${assetId} cannot be drawn.`, error)
    });
    this.#textures = textures;
    this.#attached.add(this);

    return this.#hold(() => {
      this.#attached.delete(this);
      this.#textures = null;
      textures.dispose();
      unfocus();
    });
  }
}
