// Import Third-party Dependencies
import type { SceneDocument } from "@jolly-pixel/asset.scene/client";
import { Emitter } from "@openally/emitt";

export type TemplateIsolationEvents = {
  change: (templateId: string | null) => void;
};

export class TemplateIsolation extends Emitter<TemplateIsolationEvents> {
  #document: Pick<SceneDocument, "tree" | "subscribe">;
  #templateId: string | null = null;
  #unsubscribe: (() => void)[];

  constructor(
    document: Pick<SceneDocument, "tree" | "subscribe">
  ) {
    super();
    this.#document = document;
    const leaveRemoved = (): void => {
      const id = this.#templateId;
      if (id !== null && document.tree.template(id) === undefined) {
        this.exit();
      }
    };
    this.#unsubscribe = [
      document.subscribe("change", leaveRemoved),
      document.subscribe("reset", leaveRemoved)
    ];
  }

  get templateId(): string | null {
    return this.#templateId;
  }

  enter(
    templateId: string
  ): boolean {
    if (this.#document.tree.template(templateId) === undefined) {
      return false;
    }
    if (this.#templateId !== templateId) {
      this.#templateId = templateId;
      this.emit("change", templateId);
    }

    return true;
  }

  exit(): void {
    if (this.#templateId !== null) {
      this.#templateId = null;
      this.emit("change", null);
    }
  }

  dispose(): void {
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
  }
}
