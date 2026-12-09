// Import Internal Dependencies
import type { BlockRenderSources } from "./BlockRenderSources.ts";

export type BlockRenderChange = "atlases" | "materialGroups" | "textures";

export class BlockRenderChanges {
  readonly #sources: BlockRenderSources;
  #atlasVersion: number;
  #groupsVersion: number;
  #textureVersions: Map<string, number>;

  constructor(
    sources: BlockRenderSources
  ) {
    this.#sources = sources;
    this.#atlasVersion = sources.atlases.version;
    this.#groupsVersion = this.#currentGroupsVersion();
    this.#textureVersions = this.#currentTextureVersions();
  }

  poll(): ReadonlySet<BlockRenderChange> {
    const atlasVersion = this.#sources.atlases.version;
    const groupsVersion = this.#currentGroupsVersion();
    const textureVersions = this.#currentTextureVersions();
    const changes = new Set<BlockRenderChange>();
    if (atlasVersion !== this.#atlasVersion) {
      changes.add("atlases");
    }
    if (groupsVersion !== this.#groupsVersion) {
      changes.add("materialGroups");
    }
    if (!sameVersions(textureVersions, this.#textureVersions)) {
      changes.add("textures");
    }
    this.#atlasVersion = atlasVersion;
    this.#groupsVersion = groupsVersion;
    this.#textureVersions = textureVersions;

    return changes;
  }

  #currentGroupsVersion(): number {
    return this.#sources.materialGroups?.version ?? -1;
  }

  #currentTextureVersions(): Map<string, number> {
    const { atlases } = this.#sources;
    const versions = new Map<string, number>();
    for (const { id } of atlases.blocksets) {
      const atlas = atlases.get(id);
      if (atlas !== undefined) {
        versions.set(id, atlas.texture.version);
      }
    }

    return versions;
  }
}

function sameVersions(
  current: ReadonlyMap<string, number>,
  previous: ReadonlyMap<string, number>
): boolean {
  if (current.size !== previous.size) {
    return false;
  }
  for (const [id, version] of current) {
    if (previous.get(id) !== version) {
      return false;
    }
  }

  return true;
}
