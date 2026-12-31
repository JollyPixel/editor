// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  Actor,
  actorInternals
} from "../../../../actor/Actor.ts";
import { RenderHints } from "../../../../actor/RenderHints.ts";
import {
  type ActorComponent,
  lifecycleOf
} from "../../../../actor/ActorComponent.ts";
import type { World, WorldDefaultContext } from "../../../World.ts";
import type { Logger } from "../../../Logger.ts";
import type {
  ComponentAssetResolver,
  SceneMode
} from "../definitions/ComponentDefinition.ts";
import type {
  ComponentAnchor,
  SceneActorAnchor,
  SceneAnchorsReader
} from "../definitions/ComponentAnchors.ts";
import type { SceneLookup } from "../definitions/ComponentBindings.ts";
import type { ComponentDefinitions } from "../definitions/ComponentDefinitions.ts";
import { BindingTarget } from "../BindingTarget.ts";
import type {
  JSONObject,
  SceneActorFile,
  SceneAnchorFile,
  SceneComponentFile,
  SceneConnectionFile,
  SceneOverridesFile
} from "../SceneFile.ts";
import {
  SceneExpansion,
  type ExpansionChanges,
  type ExpansionVisitor,
  type InstanceRefresh,
  type SceneExpansionReader,
  type SceneExpansionSources
} from "../SceneExpansion.ts";
import { writeSceneTransform } from "../sceneTransform.ts";
import { readSceneLayers } from "../sceneLayers.ts";
import { SceneAnchors } from "./SceneAnchors.ts";

export interface SceneInstanceOptions<
  TContext = WorldDefaultContext
> extends SceneExpansionSources {
  world: World<any, TContext>;
  mode: SceneMode;
  components: ComponentDefinitions;
  assets: ComponentAssetResolver;
  previewing?: (actorId: string) => boolean;
}

export interface SceneInstanceComponent {
  id: string;
  actorId: string;
  component: ActorComponent<any>;
  preview: boolean;
  /**
   * Connections of the file the component was built from.
   */
  connections: readonly SceneConnectionFile[];
}

interface HeldComponent {
  readonly actorId: string;
  entry: SceneComponentFile;
  built: SceneInstanceComponent | null;
}

export type SceneInstanceEvents = {
  componentBuilt: (built: SceneInstanceComponent) => void;
  componentDropped: (component: ActorComponent<any>) => void;
  anchorsChange: () => void;
};

export class SceneInstance<
  TContext = WorldDefaultContext
> extends Emitter<SceneInstanceEvents> implements SceneAnchorsReader {
  #world: World<any, TContext>;
  #mode: SceneMode;
  #previewing: (actorId: string) => boolean;
  #definitions: ComponentDefinitions;
  #assets: ComponentAssetResolver;
  #logger: Logger;
  #expansion: SceneExpansion;
  #actors = new Map<string, Actor<TContext>>();
  #ids = new Map<Actor<TContext>, string>();
  #components = new Map<string, HeldComponent>();
  #previewed = new Set<string>();
  #lookup: SceneLookup = {
    actor: (id) => this.actor(id) ?? this.#world.sceneManager.actors.find(id),
    component: (id) => this.component(id) ?? this.#findKeptComponent(id)
  };
  #anchors = new SceneAnchors(
    () => this.emit("anchorsChange")
  );

  constructor(
    options: SceneInstanceOptions<TContext>
  ) {
    super();
    const { prefabs, templates, sceneId } = options;
    this.#world = options.world;
    this.#mode = options.mode;
    this.#previewing = options.previewing ?? (() => false);
    this.#definitions = options.components;
    this.#assets = options.assets;
    this.#logger = options.world.logger.child({
      namespace: "ecs.scene-instance"
    });
    this.#expansion = new SceneExpansion(
      {
        prefabs,
        templates,
        sceneId
      },
      this.#logger
    );
  }

  get expansion(): SceneExpansionReader {
    return this.#expansion;
  }

  actor(
    id: string
  ): Actor<TContext> | null {
    return this.#actors.get(id) ?? null;
  }

  actorId(
    actor: Actor<any>
  ): string | null {
    return this.#ids.get(actor) ?? null;
  }

  actorIds(): IterableIterator<string> {
    return this.#actors.keys();
  }

  component(
    id: string
  ): ActorComponent<any> | null {
    return this.#components.get(id)?.built?.component ?? null;
  }

  * components(): IterableIterator<SceneInstanceComponent> {
    for (const { built } of this.#components.values()) {
      if (built !== null) {
        yield built;
      }
    }
  }

  * previewedComponents(): IterableIterator<SceneInstanceComponent> {
    for (const id of this.#previewed) {
      const built = this.#components.get(id)?.built ?? null;
      if (built !== null) {
        yield built;
      }
    }
  }

  * anchors(
    actorId: string
  ): IterableIterator<SceneActorAnchor> {
    const owner = this.#actors.get(actorId);
    if (owner !== undefined) {
      yield* this.#anchors.list(owner);
    }
  }

  findAnchor(
    actorId: string,
    anchor: SceneAnchorFile
  ): ComponentAnchor | null {
    const owner = this.#actors.get(actorId);

    return owner === undefined ? null : this.#anchors.find(owner, anchor);
  }

  add(
    files: Iterable<SceneActorFile>
  ): void {
    this.#expansion.expand(files, this.#builder());
  }

  override(
    instanceId: string,
    overrides: Readonly<SceneOverridesFile> | undefined
  ): void {
    this.#apply(this.#expansion.override(instanceId, overrides));
  }

  refresh(
    sceneId: string
  ): void {
    this.#refresh(this.#expansion.refreshScene(sceneId));
  }

  refreshTemplate(
    templateId: string
  ): void {
    this.#refresh(this.#expansion.refreshTemplate(templateId));
  }

  remove(
    id: string
  ): void {
    const actor = this.#actors.get(id);
    if (actor === undefined) {
      return;
    }

    const subtree = [actor];
    for (const node of actor.walk()) {
      subtree.push(node.actor);
    }
    actorInternals.destroy(actor);

    for (const removed of subtree) {
      const removedId = this.#ids.get(removed);
      if (removedId !== undefined) {
        this.#ids.delete(removed);
        this.#actors.delete(removedId);
        this.#expansion.forget(removedId);
      }
    }
    for (const [componentId, { actorId }] of this.#components) {
      if (!this.#actors.has(actorId)) {
        this.#forgetComponent(componentId);
      }
    }
  }

  reparent(
    id: string,
    parentId: string | null,
    anchor?: SceneAnchorFile
  ): void {
    const actor = this.#actors.get(id);
    if (actor === undefined) {
      return;
    }

    const parent = parentId === null ?
      null :
      this.#actors.get(parentId) ?? null;
    actor.reparent(parent, true);
    this.#seat(actor, parent, anchor);
  }

  write(
    id: string,
    file: Pick<SceneActorFile, "name" | "visible" | "layers" | "transform">
  ): void {
    const actor = this.#actors.get(id);
    if (actor === undefined) {
      return;
    }

    actor.name = file.name;
    actor.transform.visible = file.visible;
    actor.layers = readSceneLayers(file);
    writeSceneTransform(actor.transform, file.transform);
  }

  removeComponent(
    id: string
  ): void {
    const component = this.component(id);
    if (component !== null) {
      lifecycleOf(component).destroy();
    }
    this.#forgetComponent(id);
  }

  rebuildComponent(
    actorId: string,
    entry: SceneComponentFile
  ): void {
    this.removeComponent(entry.id);

    const actor = this.#actors.get(actorId);
    if (actor !== undefined) {
      this.#buildComponents(actorId, actor, [entry]);
    }
  }

  refreshAsset(
    assetId: string
  ): boolean {
    const users = [...this.#components.values()].filter(
      ({ entry }) => Object.values(entry.assets).some(
        (reference) => reference?.id === assetId
      )
    );
    for (const { actorId, entry } of users) {
      this.rebuildComponent(actorId, entry);
    }

    return users.length > 0;
  }

  refreshPreview(
    actorIds: Iterable<string>
  ): void {
    const scope = new Set(actorIds);
    const previewable = [...this.#components.values()].filter(
      ({ actorId, entry }) => scope.has(actorId) && this.#previewable(entry)
    );
    for (const { actorId, entry } of previewable) {
      this.rebuildComponent(actorId, entry);
    }
  }

  applyComponent(
    id: string,
    type: string,
    data: Readonly<JSONObject>
  ): boolean {
    const held = this.#components.get(id);
    if (
      held === undefined ||
      held.built === null ||
      !this.#definitions.apply(held.built.component, type, data)
    ) {
      return false;
    }

    held.entry = {
      ...held.entry,
      data
    };

    return true;
  }

  clear(): void {
    for (const actor of this.#actors.values()) {
      if (actor.parent === null || !this.#ids.has(actor.parent)) {
        actorInternals.destroy(actor);
      }
    }
    for (const id of this.#components.keys()) {
      this.#forgetComponent(id);
    }
    this.#actors.clear();
    this.#ids.clear();
    this.#expansion.clear();
  }

  #builder(): ExpansionVisitor {
    const kept = new Set<string>();

    return {
      accepts: (file) => this.#accepts(file, kept),
      addActor: (file) => this.#addActor(file),
      addTemplateComponents: (instanceId, entries) => this.#addTemplateComponents(instanceId, entries)
    };
  }

  #accepts(
    file: SceneActorFile,
    kept: Set<string>
  ): boolean {
    if (this.#actors.has(file.id)) {
      this.#logger.warn("Duplicate actor id skipped", { id: file.id });

      return false;
    }

    const existing = this.#world.sceneManager.actors.find(file.id);
    if (
      (file.parentId !== null && kept.has(file.parentId)) ||
      existing?.live
    ) {
      kept.add(file.id);

      return false;
    }

    if (file.parentId !== null && !this.#actors.has(file.parentId)) {
      this.#logger.warn("Actor without a built parent skipped", {
        id: file.id,
        parentId: file.parentId
      });

      return false;
    }

    return true;
  }

  #addActor(
    file: SceneActorFile
  ): void {
    const parent = file.parentId === null ?
      null :
      this.#actors.get(file.parentId) ?? null;
    const actor = new Actor<TContext>(this.#world, {
      name: file.name,
      parent,
      visible: file.visible,
      layers: readSceneLayers(file),
      persistentId: this.#world.sceneManager.actors.find(file.id) === null ?
        file.id :
        undefined,
      render: this.#mode === "play" ?
        (parent?.render ?? RenderHints.NONE).inherit(file.render) :
        undefined
    });
    this.#seat(actor, parent, file.anchor);
    writeSceneTransform(actor.transform, file.transform);
    this.#actors.set(file.id, actor);
    this.#ids.set(actor, file.id);
    this.#relinkPreviews(file.id);
    this.#buildComponents(file.id, actor, file.components);
  }

  #addTemplateComponents(
    instanceId: string,
    entries: Iterable<SceneComponentFile>
  ): void {
    const actor = this.#actors.get(instanceId);
    const added = [...entries];
    if (actor === undefined || added.length === 0) {
      return;
    }

    const own: SceneComponentFile[] = [];
    for (const [id, { actorId, entry }] of this.#components) {
      if (actorId === instanceId) {
        own.push(entry);
        this.removeComponent(id);
      }
    }
    this.#buildComponents(instanceId, actor, [...added, ...own]);
  }

  #refresh(
    refreshes: Iterable<InstanceRefresh>
  ): void {
    for (const refresh of refreshes) {
      if (refresh.kind === "changed") {
        this.#apply(refresh.changes);
      }
      else {
        this.#expandAgain(refresh.instanceId);
      }
    }
  }

  #expandAgain(
    instanceId: string
  ): void {
    const { rootIds, componentIds } = this.#expansion.collapse(instanceId);
    for (const componentId of componentIds) {
      this.removeComponent(componentId);
    }
    for (const rootId of rootIds) {
      this.remove(rootId);
    }
    this.#expansion.expandAgain(instanceId, this.#builder());
  }

  #apply(
    changes: ExpansionChanges
  ): void {
    for (const file of changes.actors) {
      this.write(file.id, file);
    }
    for (const { actorId, entry, rebuild } of changes.components) {
      if (
        rebuild ||
        !this.applyComponent(entry.id, entry.type, entry.data)
      ) {
        this.rebuildComponent(actorId, entry);
      }
    }
  }

  #buildComponents(
    actorId: string,
    actor: Actor<TContext>,
    entries: Iterable<SceneComponentFile>
  ): void {
    const preview = this.#mode === "edit" && this.#previewing(actorId);
    const previewable: SceneComponentFile[] = [];
    let siblingBuilt = false;
    for (const entry of entries) {
      if (preview && this.#previewable(entry)) {
        previewable.push(entry);
      }
      else {
        this.#buildComponent(actorId, actor, entry, preview);
        siblingBuilt = true;
      }
    }

    if (preview && siblingBuilt) {
      for (const id of [...this.#previewed]) {
        const held = this.#components.get(id);
        if (held?.actorId === actorId) {
          this.removeComponent(id);
          previewable.push(held.entry);
        }
      }
    }
    for (const entry of previewable) {
      this.#buildComponent(actorId, actor, entry, preview);
    }
  }

  #buildComponent(
    actorId: string,
    actor: Actor<TContext>,
    entry: SceneComponentFile,
    preview: boolean
  ): void {
    const held: HeldComponent = {
      actorId,
      entry,
      built: null
    };
    this.#components.set(entry.id, held);
    if (this.#definitions.find(entry.type) === null) {
      if (this.#mode === "play") {
        this.#logger.warn("Unknown component type skipped", {
          type: entry.type,
          actor: actor.name
        });
      }

      return;
    }

    const missing = this.#mode === "play" ?
      this.#definitions.missingAsset(entry, this.#world.assetCoordinator) :
      null;
    if (missing !== null) {
      this.#logger.warn("Missing asset skipped", {
        actor: actor.name,
        type: entry.type,
        assetId: missing.reference.id
      });

      return;
    }

    const component = this.#definitions.create(actor, entry, {
      mode: this.#mode,
      preview,
      resolver: this.#assets,
      scene: this.#lookup
    });
    if (component === null) {
      return;
    }

    held.built = {
      id: entry.id,
      actorId,
      component,
      preview: preview && this.#previewable(entry),
      connections: entry.connections ?? []
    };
    if (held.built.preview) {
      this.#previewed.add(entry.id);
    }
    this.#relinkPreviews(entry.id);
    const anchors = this.#definitions.anchors(component);
    if (anchors !== null) {
      this.#anchors.provide(entry.id, actor, anchors);
    }
    this.emit("componentBuilt", held.built);
  }

  #relinkPreviews(
    targetId: string
  ): void {
    for (const id of this.#previewed) {
      const held = this.#components.get(id);
      if (held === undefined || held.built === null) {
        continue;
      }

      const { built, entry } = held;
      const refers = Object.values(entry.bindings ?? {}).some(
        (binding) => binding !== null && BindingTarget.from(binding).id === targetId
      );
      if (refers) {
        this.#definitions.relink(built.component, entry, this.#lookup);
      }
    }
  }

  #findKeptComponent(
    id: string
  ): ActorComponent<any> | null {
    for (const { actor } of this.#world.sceneManager.tree.walk()) {
      for (const component of actor.components) {
        if (lifecycleOf(component).live && this.#definitions.fileId(component) === id) {
          return component;
        }
      }
    }

    return null;
  }

  #previewable(
    entry: SceneComponentFile
  ): boolean {
    return this.#definitions.find(entry.type)?.previewable === true;
  }

  #seat(
    actor: Actor<TContext>,
    parent: Actor<TContext> | null,
    anchor: SceneAnchorFile | undefined
  ): void {
    if (parent !== null && anchor !== undefined) {
      this.#anchors.seat(actor, parent, anchor);
    }
  }

  #forgetComponent(
    id: string
  ): void {
    const built = this.#components.get(id)?.built ?? null;
    this.#components.delete(id);
    if (built !== null) {
      this.#previewed.delete(id);
      this.#anchors.forget(id);
      this.emit("componentDropped", built.component);
    }
  }
}
