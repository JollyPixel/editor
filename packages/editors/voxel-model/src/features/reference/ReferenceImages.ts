// Import Third-party Dependencies
import type * as THREE from "three";
import { Emitter } from "@openally/emitt";
import type { AssetReferenceData } from "@jolly-pixel/asset";
import {
  REFERENCE_IMAGE_DEFAULTS,
  type ModelDocument,
  type ReferenceImageJSON
} from "@jolly-pixel/asset.voxel-model/client";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { combineReleases } from "../../shared/combineReleases.ts";
import type { ModelAccessSignals } from "../../access/ModelAccess.ts";

// CONSTANTS
const kMissingImage = "The image no longer exists.";

export interface ReferencePicture {
  readonly map: THREE.Texture;
  readonly aspect: number;
}

export type ReferenceLeaseEvents = {
  change: () => void;
};

export interface ReferenceLease {
  readonly picture: ReferencePicture | null;
  readonly problem: string | null;
  subscribe(event: "change", listener: () => void): () => void;
  release(): void;
}

export interface ReferenceAssets {
  has(reference: AssetReferenceData): boolean;
  canImport(): boolean;
  pick(): Promise<AssetReferenceData | null>;
  importImage(): Promise<AssetReferenceData | null>;
  open(reference: AssetReferenceData): ReferenceLease;
  subscribe(listener: () => void): () => void;
}

export type ReferenceImage = Readonly<ReferenceImageJSON>;
export type ReferencePlacement = Omit<ReferenceImageJSON, keyof AssetReferenceData>;

export type ReferenceImagesEvents = {
  change: () => void;
};

export interface ReferenceImagesOptions {
  document: ModelDocument;
  access: ModelAccessSignals;
  assets: ReferenceAssets;
}

interface OpenReference {
  readonly id: string;
  readonly lease: ReferenceLease;
}

export class ReferenceImages extends Emitter<ReferenceImagesEvents> {
  #document: ModelDocument;
  #access: ModelAccessSignals;
  #assets: ReferenceAssets;
  #stored: ReferenceImage | null = null;
  #preview: Partial<ReferencePlacement> = {};
  #open: OpenReference | null = null;
  #linkProblem: string | null = null;
  #release: () => void;

  constructor(
    options: ReferenceImagesOptions
  ) {
    super();
    this.#document = options.document;
    this.#access = options.access;
    this.#assets = options.assets;
    this.#release = combineReleases([
      this.#document.subscribe("change", this.#follow),
      this.#document.subscribe("reset", this.#follow),
      this.#access.subscribe("change", () => this.emit("change")),
      this.#assets.subscribe(this.#sync)
    ]);
    this.#follow();
  }

  get image(): ReferenceImage | null {
    return this.#stored === null ?
      null :
      { ...this.#stored, ...this.#preview };
  }

  get picture(): ReferencePicture | null {
    return this.#open?.lease.picture ?? null;
  }

  get problem(): string | null {
    if (this.#stored !== null && !this.#assets.has(this.#stored)) {
      return kMissingImage;
    }

    return this.#linkProblem ?? this.#open?.lease.problem ?? null;
  }

  get editable(): boolean {
    return this.#access.current.has("reference");
  }

  get importable(): boolean {
    return this.editable && this.#assets.canImport();
  }

  async choose(): Promise<void> {
    await this.#link(() => this.#assets.pick());
  }

  async importImage(): Promise<void> {
    await this.#link(() => this.#assets.importImage());
  }

  preview(
    placement: Partial<ReferencePlacement>
  ): void {
    if (this.editable && this.#stored !== null) {
      this.#preview = placement;
      this.emit("change");
    }
  }

  change(
    placement: Partial<ReferencePlacement>
  ): void {
    if (this.editable && this.#stored !== null) {
      this.#document.changeReferenceImage({
        ...this.#stored,
        ...placement
      });
    }
  }

  remove(): void {
    if (this.editable && this.#stored !== null) {
      this.#document.changeReferenceImage(null);
    }
  }

  dispose(): void {
    this.#release();
    this.#close();
    this.removeAllListeners();
  }

  async #link(
    request: () => Promise<AssetReferenceData | null>
  ): Promise<void> {
    this.#linkProblem = null;
    try {
      const reference = await request();
      if (reference !== null && this.editable) {
        this.#document.changeReferenceImage({
          ...REFERENCE_IMAGE_DEFAULTS,
          id: reference.id,
          kind: reference.kind
        });
      }
    }
    catch (error) {
      this.#linkProblem = errorMessage(error);
    }
    this.emit("change");
  }

  readonly #follow = (): void => {
    const { referenceImage } = this.#document.tree;
    if (referenceImage !== this.#stored) {
      this.#stored = referenceImage;
      this.#preview = {};
      this.#sync();
    }
  };

  readonly #sync = (): void => {
    const stored = this.#stored;
    const wanted = stored?.shown === true && this.#assets.has(stored) ?
      stored :
      null;
    if (wanted?.id !== this.#open?.id) {
      this.#close();
      this.#linkProblem = null;
      if (wanted !== null) {
        const lease = this.#assets.open(wanted);
        lease.subscribe("change", () => this.emit("change"));
        this.#open = {
          id: wanted.id,
          lease
        };
      }
    }
    this.emit("change");
  };

  #close(): void {
    const open = this.#open;
    this.#open = null;
    open?.lease.release();
  }
}
