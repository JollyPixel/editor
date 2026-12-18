// Import Internal Dependencies
import type { ReferenceImageJSON } from "./ReferenceImage.ts";

export class ModelReference {
  #image: Readonly<ReferenceImageJSON> | null = null;

  get image(): Readonly<ReferenceImageJSON> | null {
    return this.#image;
  }

  load(
    image: Readonly<ReferenceImageJSON> | null
  ): void {
    this.#image = image === null ? null : Object.freeze({ ...image });
  }

  clear(): void {
    this.#image = null;
  }

  toJSON(): ReferenceImageJSON | null {
    return this.#image === null ? null : { ...this.#image };
  }
}
