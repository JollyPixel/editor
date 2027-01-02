// Import Third-party Dependencies
import {
  AssetPath,
  type AssetReference,
  type AssetReferenceData,
  type AssetType
} from "@jolly-pixel/asset";
import type { AssetKindDescriptor } from "@jolly-pixel/asset-server";
import { SCENE_ASSET } from "@jolly-pixel/asset.scene/client";
import type { EditorSession } from "@jolly-pixel/editor.host";

// Import Internal Dependencies
import type { SceneAssetSlots } from "./SceneEditing.ts";

// CONSTANTS
const kMissingName = "Missing asset";

export interface SessionAssetSlotsOptions {
  session: Pick<EditorSession, "catalog" | "pickAsset">;
  sceneId: string;
  descriptors: Iterable<AssetKindDescriptor>;
  open: ((assetId: string, reveal?: string) => void) | null;
}

export class SessionAssetSlots implements SceneAssetSlots {
  readonly open: (
    (reference: AssetReferenceData, reveal?: string) => void
  ) | null;

  #session: Pick<EditorSession, "catalog" | "pickAsset">;
  #sceneId: string;
  #descriptors: ReadonlyMap<string, AssetKindDescriptor>;

  constructor(
    options: SessionAssetSlotsOptions
  ) {
    const { open } = options;

    this.#session = options.session;
    this.#sceneId = options.sceneId;
    this.#descriptors = new Map(
      Array.from(options.descriptors, (descriptor) => [descriptor.kind, descriptor])
    );
    this.open = open === null ?
      null :
      (reference, reveal) => open(reference.id, reveal);
  }

  name(
    reference: AssetReferenceData
  ): string {
    const record = this.#session.catalog.record(reference.id);

    return record === undefined ?
      kMissingName :
      new AssetPath(record.path).name;
  }

  canLoad(
    reference: AssetReference<unknown>
  ): boolean {
    return this.#session.catalog.record(
      reference.id.value
    )?.kind === reference.kind.value;
  }

  async pick(
    type: AssetType<unknown>,
    current: AssetReferenceData | null
  ): Promise<AssetReferenceData | null> {
    const descriptor = this.#descriptors.get(type.kind.value);
    if (descriptor === undefined) {
      throw new Error(
        `SessionAssetSlots: no "${type.kind.value}" descriptor to pick from.`
      );
    }

    return this.#session.pickAsset({
      kinds: [descriptor],
      title: `Pick a ${descriptor.label.toLowerCase()}`,
      current
    });
  }

  pickScene(): Promise<AssetReferenceData | null> {
    return this.#session.pickAsset({
      kinds: [SCENE_ASSET],
      title: "Pick a scene to include",
      accepts: (scene) => this.canInclude(scene)
    });
  }

  canInclude(
    { id }: Pick<AssetReferenceData, "id">
  ): boolean {
    return id !== this.#sceneId &&
      this.#session.catalog.dependencies.transitiveDependencies(id).every(
        (dependency) => dependency.id !== this.#sceneId
      );
  }

  subscribe(
    listener: () => void
  ): () => void {
    const { catalog } = this.#session;
    catalog.on("change", listener);

    return () => catalog.off("change", listener);
  }
}
