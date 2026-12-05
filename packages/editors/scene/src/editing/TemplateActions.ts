// Import Third-party Dependencies
import {
  isPlainActor,
  isSceneActor,
  isSceneInstance,
  ownedCopy,
  SceneIdRemap,
  SceneTransform,
  TemplateReference,
  type SceneAnchorJSON,
  type SceneDocument,
  type SceneTemplateJSON,
  type SceneTemplateReferenceJSON
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { SceneAccess } from "../access/SceneAccess.ts";
import {
  SCENE_HISTORY_SCOPE,
  type SceneHistory
} from "../features/history/sceneHistory.ts";
import type { TemplateLibraries } from "../scene/TemplateLibraries.ts";
import type { SelectionStore } from "../state/SelectionStore.ts";
import type { TemplateIsolation } from "../state/TemplateIsolation.ts";
import type {
  SceneAssetSlots,
  SceneLiveView
} from "./SceneEditing.ts";

// CONSTANTS
const kTemplateName = "Template";

export interface TemplateActionsOptions {
  document: SceneDocument;
  history: Pick<SceneHistory, "record">;
  selection: Pick<SelectionStore, "ids" | "select">;
  isolation: Pick<TemplateIsolation, "templateId" | "enter" | "exit">;
  libraries: Pick<TemplateLibraries, "find">;
  live: Pick<SceneLiveView, "instanceActors" | "instanceComponents">;
  assetSlots: Pick<SceneAssetSlots, "open">;
  access: Pick<SceneAccess, "can">;
}

export class TemplateActions {
  #document: SceneDocument;
  #history: Pick<SceneHistory, "record">;
  #selection: Pick<SelectionStore, "ids" | "select">;
  #isolation: Pick<TemplateIsolation, "templateId" | "enter" | "exit">;
  #libraries: Pick<TemplateLibraries, "find">;
  #live: Pick<SceneLiveView, "instanceActors" | "instanceComponents">;
  #assetSlots: Pick<SceneAssetSlots, "open">;
  #access: Pick<SceneAccess, "can">;
  #outside: readonly string[] = [];

  constructor(
    options: TemplateActionsOptions
  ) {
    this.#document = options.document;
    this.#history = options.history;
    this.#selection = options.selection;
    this.#isolation = options.isolation;
    this.#libraries = options.libraries;
    this.#live = options.live;
    this.#assetSlots = options.assetSlots;
    this.#access = options.access;
  }

  create(): string | null {
    if (!this.#access.can("hierarchy")) {
      return null;
    }

    const id = this.#document.addTemplate({ name: kTemplateName });
    if (id !== null) {
      this.edit(id);
    }

    return id;
  }

  canCreateFrom(
    id: string
  ): boolean {
    const actor = this.#document.tree.actor(id);

    return this.#access.can("hierarchy") &&
      actor !== undefined &&
      isPlainActor(actor) &&
      !isSceneInstance(actor);
  }

  createFrom(
    id: string
  ): string | null {
    const { tree } = this.#document;
    const actor = tree.actor(id);
    if (actor === undefined || !this.canCreateFrom(id)) {
      return null;
    }

    const [root, ...content] = tree.copySubtree(id);
    if (root === undefined || !isSceneActor(root)) {
      return null;
    }

    const template: SceneTemplateJSON = {
      kind: "template",
      id: root.id,
      name: actor.name,
      parentId: null,
      visible: true,
      transform: SceneTransform.create(),
      components: root.components
    };
    const instanceId = this.#history.record(SCENE_HISTORY_SCOPE, "Create template", () => {
      if (!this.#document.addSubtree([template, ...content])) {
        return null;
      }

      const placed = this.#document.addActor({
        name: actor.name,
        parentId: actor.parentId,
        beforeId: id,
        visible: actor.visible,
        transform: ownedCopy(actor.transform),
        template: { id: template.id },
        ...actor.anchor === undefined ? {} : { anchor: ownedCopy(actor.anchor) }
      });
      if (placed !== null) {
        this.#document.remove(id);
      }

      return placed;
    });
    if (instanceId !== null) {
      this.#selection.select([instanceId]);
    }

    return instanceId;
  }

  place(
    reference: SceneTemplateReferenceJSON,
    parentId: string | null = null,
    anchor?: SceneAnchorJSON
  ): string | null {
    if (!this.#access.can("hierarchy")) {
      return null;
    }

    const { tree } = this.#document;
    const placed = parentId !== null && tree.canContain(parentId) ? parentId : null;
    const id = this.#document.addActor({
      name: this.#libraries.find(reference)?.name ?? kTemplateName,
      parentId: placed,
      template: structuredClone(reference),
      ...placed !== null && anchor !== undefined ? { anchor: { ...anchor } } : {}
    });
    if (id !== null) {
      this.#selection.select([id]);
    }

    return id;
  }

  canUnpack(
    id: string
  ): boolean {
    return this.#access.can("hierarchy") &&
      this.#document.tree.actor(id)?.template !== undefined;
  }

  unpack(
    id: string
  ): boolean {
    const { tree } = this.#document;
    const instance = tree.actor(id);
    if (!this.canUnpack(id) || instance === undefined) {
      return false;
    }

    const expanded = Array.from(this.#live.instanceActors(id));
    const rootComponents = Array.from(this.#live.instanceComponents(id));
    const remap = new SceneIdRemap();
    for (const file of expanded) {
      remap.renew(file.id, file.components);
    }
    for (const component of rootComponents) {
      remap.renewComponent(component.id);
    }
    const {
      template: _template,
      overrides: _overrides,
      ...plain
    } = instance;
    const nodes = [
      {
        ...plain,
        components: [...rootComponents, ...plain.components]
      },
      ...expanded,
      ...tree.subtree(id).slice(1)
    ].map((node) => remap.node(node));

    return this.#history.record(SCENE_HISTORY_SCOPE, "Unpack template instance", () => {
      const beforeId = tree.findNextSibling(id);

      return this.#document.remove(id) && this.#document.addSubtree(nodes, beforeId);
    });
  }

  edit(
    templateId: string
  ): boolean {
    const wasOutside = this.#isolation.templateId === null;
    const outside = this.#selection.ids;
    if (!this.#isolation.enter(templateId)) {
      return false;
    }
    if (wasOutside) {
      this.#outside = outside;
    }
    this.#selection.select([templateId]);

    return true;
  }

  canOpen(
    reference: SceneTemplateReferenceJSON
  ): boolean {
    return reference.scene === undefined ?
      this.#libraries.find(reference) !== null :
      this.#assetSlots.open !== null;
  }

  open(
    reference: SceneTemplateReferenceJSON
  ): boolean {
    if (reference.scene === undefined) {
      return this.edit(reference.id);
    }
    if (this.#assetSlots.open === null) {
      return false;
    }
    this.#assetSlots.open(reference.scene, reference.id);

    return true;
  }

  done(): void {
    if (this.#isolation.templateId === null) {
      return;
    }

    this.#isolation.exit();
    const { tree } = this.#document;
    this.#selection.select(this.#outside.filter((id) => tree.has(id)));
    this.#outside = [];
  }

  selectInstances(
    reference: SceneTemplateReferenceJSON
  ): string[] {
    const template = TemplateReference.from(reference);
    const ids = Array.from(this.#document.tree.scopedActors(null))
      .filter((actor) => template.matches(actor.template))
      .map(({ id }) => id);
    if (this.#isolation.templateId !== null) {
      this.#isolation.exit();
      this.#outside = [];
    }
    this.#selection.select(ids);

    return ids;
  }

  changeExported(
    templateId: string,
    exported: boolean
  ): boolean {
    return this.#access.can("hierarchy") &&
      this.#document.changeExported(templateId, exported);
  }

  duplicate(
    templateId: string
  ): string | null {
    const { tree } = this.#document;
    if (!this.#access.can("hierarchy") || tree.template(templateId) === undefined) {
      return null;
    }

    const copy = tree.copySubtree(templateId);

    return copy[0] !== undefined && this.#document.addSubtree(copy) ? copy[0].id : null;
  }

  remove(
    templateId: string
  ): boolean {
    return this.#access.can("hierarchy") &&
      this.#document.tree.template(templateId) !== undefined &&
      this.#document.remove(templateId);
  }
}
