// Import Internal Dependencies
import type { MaterialMap } from "../../model/TerrainMaterials.ts";
import type { MaterialImage } from "./MaterialTextureStore.ts";

export interface DecodedMaterialImage extends MaterialImage {
  close(): void;
}

export interface MaterialImageSource {
  read(): Promise<Uint8Array | null>;
}

export interface MaterialTextureTarget {
  materialTextureSize: number;
  writeMaterialMap(
    slot: number,
    map: MaterialMap,
    image: MaterialImage | null
  ): void;
}

export interface MaterialTextureLoaderOptions<TSource extends MaterialImageSource> {
  view: MaterialTextureTarget;
  decode?(bytes: Uint8Array, size: number): Promise<DecodedMaterialImage>;
  failed?(source: TSource, error: unknown): void;
}

interface MapState<TSource> {
  readonly key: string;
  readonly slot: number;
  readonly map: MaterialMap;
  source: TSource | null;
  generation: number;
}

export class MaterialTextureLoader<TSource extends MaterialImageSource = MaterialImageSource> {
  #view: MaterialTextureTarget;
  #decode: (bytes: Uint8Array, size: number) => Promise<DecodedMaterialImage>;
  #failed: ((source: TSource, error: unknown) => void) | undefined;
  #maps = new Map<string, MapState<TSource>>();
  #decodes = 0;
  #disposed = false;

  constructor(
    options: MaterialTextureLoaderOptions<TSource>
  ) {
    this.#view = options.view;
    this.#decode = options.decode ?? decodeMaterialImage;
    this.#failed = options.failed;
  }

  get decoding(): boolean {
    return this.#decodes > 0;
  }

  get textureSize(): number {
    return this.#view.materialTextureSize;
  }

  set textureSize(
    size: number
  ) {
    if (size === this.#view.materialTextureSize) {
      return;
    }

    this.#view.materialTextureSize = size;
    for (const state of this.#maps.values()) {
      void this.#write(state);
    }
  }

  assign(
    slot: number,
    map: MaterialMap,
    source: TSource | null
  ): void {
    const key = mapKey(slot, map);
    let state = this.#maps.get(key);
    if (state === undefined) {
      state = { key, slot, map, source: null, generation: 0 };
      this.#maps.set(key, state);
    }
    if (state.source === source) {
      return;
    }

    state.source = source;
    void this.#write(state);
  }

  reload(
    slot: number,
    map: MaterialMap
  ): void {
    const state = this.#maps.get(mapKey(slot, map));
    if (state !== undefined) {
      void this.#write(state);
    }
  }

  forget(
    slot: number
  ): void {
    for (const [key, state] of this.#maps) {
      if (state.slot === slot) {
        state.generation++;
        this.#maps.delete(key);
      }
    }
  }

  dispose(): void {
    this.#disposed = true;
    this.#maps.clear();
  }

  async #write(
    state: MapState<TSource>
  ): Promise<void> {
    const generation = ++state.generation;
    const { slot, map, source } = state;
    const current = () => !this.#disposed &&
      state.generation === generation &&
      this.#maps.get(state.key) === state;
    if (source === null) {
      this.#view.writeMaterialMap(slot, map, null);

      return;
    }

    try {
      const bytes = await source.read();
      if (!current()) {
        return;
      }
      if (bytes === null) {
        this.#view.writeMaterialMap(slot, map, null);

        return;
      }

      this.#decodes++;
      try {
        const image = await this.#decode(bytes, this.#view.materialTextureSize);
        try {
          if (current()) {
            this.#view.writeMaterialMap(slot, map, image);
          }
        }
        finally {
          image.close();
        }
      }
      finally {
        this.#decodes--;
      }
    }
    catch (error) {
      if (current()) {
        this.#view.writeMaterialMap(slot, map, null);
        this.#failed?.(source, error);
      }
    }
  }
}

export function decodeMaterialImage(
  bytes: Uint8Array,
  size: number
): Promise<DecodedMaterialImage> {
  return createImageBitmap(new Blob([bytes.slice()]), {
    resizeWidth: size,
    resizeHeight: size,
    resizeQuality: "high",
    premultiplyAlpha: "none",
    colorSpaceConversion: "none"
  });
}

function mapKey(
  slot: number,
  map: MaterialMap
): string {
  return `${slot}:${map}`;
}
