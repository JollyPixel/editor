// Import Internal Dependencies
import { SCENE_KIND } from "./kinds.ts";
import type { SceneTemplateReferenceJSON } from "./types.ts";

interface TemplateReferenceSource {
  readonly id: string;
  readonly scene?: { readonly id: string; };
}

export class TemplateReference {
  static from(
    reference: TemplateReferenceSource
  ): TemplateReference {
    return new TemplateReference(reference.id, reference.scene?.id ?? null);
  }

  readonly id: string;
  readonly sceneId: string | null;

  constructor(
    id: string,
    sceneId: string | null = null
  ) {
    this.id = id;
    this.sceneId = sceneId;
  }

  get local(): boolean {
    return this.sceneId === null;
  }

  get key(): string {
    return this.sceneId === null ?
      encodeURIComponent(this.id) :
      `${encodeURIComponent(this.sceneId)}#${encodeURIComponent(this.id)}`;
  }

  matches(
    reference: TemplateReferenceSource | undefined
  ): boolean {
    return reference !== undefined &&
      reference.id === this.id &&
      (reference.scene?.id ?? null) === this.sceneId;
  }

  toJSON(): SceneTemplateReferenceJSON {
    return this.sceneId === null ?
      { id: this.id } :
      {
        id: this.id,
        scene: {
          id: this.sceneId,
          kind: SCENE_KIND
        }
      };
  }
}
