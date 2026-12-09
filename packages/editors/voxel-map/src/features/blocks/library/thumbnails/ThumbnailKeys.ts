// Import Third-party Dependencies
import type { ResolvedBlockDefinition } from "@jolly-pixel/voxel.renderer";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { AtlasSnapshot } from "../../rendering/AtlasPixels.ts";
import type { BlockPreviewEntry } from "../../rendering/BlockPreviewMeshes.ts";
import type { BlockRenderSources } from "../../rendering/BlockRenderSources.ts";

// CONSTANTS
const kFormat = 1;

export type ThumbnailSubject = Pick<BlockPreviewEntry, "block">;

export type ThumbnailKeysEvents = {
  resolved: (key: string) => void;
};

interface SubjectKey {
  readonly snapshot: AtlasSnapshot | null;
  key: string | null | undefined;
}

export class ThumbnailKeys extends Emitter<ThumbnailKeysEvents> {
  readonly #sources: BlockRenderSources;
  readonly #digests = new WeakMap<AtlasSnapshot, Promise<string>>();
  readonly #subjects = new WeakMap<ThumbnailSubject, SubjectKey>();

  constructor(
    sources: BlockRenderSources
  ) {
    super();
    this.#sources = sources;
  }

  peek(
    subject: ThumbnailSubject
  ): string | undefined {
    const snapshot = this.#snapshot(subject.block);
    const known = this.#subjects.get(subject);
    if (known !== undefined && known.snapshot === snapshot) {
      return known.key ?? undefined;
    }

    const resolving: SubjectKey = {
      snapshot,
      key: undefined
    };
    this.#subjects.set(subject, resolving);
    this.compute(subject.block).then(
      (key) => {
        resolving.key = key;
        if (key !== null) {
          this.emit("resolved", key);
        }
      },
      () => {
        resolving.key = null;
      }
    );

    return undefined;
  }

  async compute(
    block: ResolvedBlockDefinition
  ): Promise<string | null> {
    const blocksetId = block.defaultTexture?.blocksetId;
    const atlas = this.#sources.atlases.get(blocksetId);
    const snapshot = this.#snapshot(block);
    if (atlas === undefined || snapshot === null) {
      return null;
    }

    const digest = await this.#digest(snapshot);
    const group = block.materialGroup === undefined ?
      null :
      this.#sources.materialGroups?.get(block.materialGroup) ?? null;

    return sha256(new TextEncoder().encode(JSON.stringify([
      kFormat,
      atlas.def.tileSize,
      digest,
      group,
      block
    ])));
  }

  #snapshot(
    block: ResolvedBlockDefinition
  ): AtlasSnapshot | null {
    return this.#sources.atlasPixels.read(block.defaultTexture?.blocksetId);
  }

  #digest(
    snapshot: AtlasSnapshot
  ): Promise<string> {
    let digest = this.#digests.get(snapshot);
    if (digest === undefined) {
      digest = sha256(new Uint8Array(snapshot.pixels.data));
      this.#digests.set(snapshot, digest);
    }

    return digest;
  }
}

async function sha256(
  data: ArrayBufferView<ArrayBuffer>
): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", data);

  return Array.from(
    new Uint8Array(hash),
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");
}
