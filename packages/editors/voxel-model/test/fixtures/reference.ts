// Import Third-party Dependencies
import * as THREE from "three";
import { Emitter } from "@openally/emitt";
import type { AssetReferenceData } from "@jolly-pixel/asset";
import { ModelDocument } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  ReferenceImages,
  type ReferenceAssets,
  type ReferenceLease,
  type ReferenceLeaseEvents
} from "#src/features/reference/ReferenceImages.ts";
import { modelAccess } from "./modelAccess.ts";

export class FakeReferenceLease extends Emitter<ReferenceLeaseEvents> implements ReferenceLease {
  picture: { map: THREE.Texture; aspect: number; } | null = {
    map: new THREE.Texture(),
    aspect: 2
  };
  problem: string | null = null;
  released = false;

  release(): void {
    this.released = true;
  }
}

export class FakeReferenceAssets implements ReferenceAssets {
  readonly ids = new Set(["sheet", "photo"]);
  readonly opened: Array<{ id: string; lease: FakeReferenceLease; }> = [];
  readonly #changes = new Emitter<ReferenceLeaseEvents>();
  next: AssetReferenceData | null = { id: "sheet", kind: "texture" };
  creatable = true;
  failure: Error | null = null;
  openProblem: string | null = null;

  has(
    reference: AssetReferenceData
  ): boolean {
    return this.ids.has(reference.id);
  }

  canImport(): boolean {
    return this.creatable;
  }

  pick(): Promise<AssetReferenceData | null> {
    return Promise.resolve(this.next);
  }

  importImage(): Promise<AssetReferenceData | null> {
    return this.failure === null ?
      Promise.resolve(this.next) :
      Promise.reject(this.failure);
  }

  open(
    reference: AssetReferenceData
  ): ReferenceLease {
    const lease = new FakeReferenceLease();
    if (this.openProblem !== null) {
      lease.picture = null;
      lease.problem = this.openProblem;
    }
    this.opened.push({ id: reference.id, lease });

    return lease;
  }

  subscribe(
    listener: () => void
  ): () => void {
    return this.#changes.subscribe("change", listener);
  }

  delete(
    id: string
  ): void {
    this.ids.delete(id);
    this.#changes.emit("change");
  }
}

export function createReferenceFixture() {
  const document = new ModelDocument();
  const access = modelAccess();
  const assets = new FakeReferenceAssets();
  const images = new ReferenceImages({ document, access, assets });

  return { document, access, assets, images };
}
