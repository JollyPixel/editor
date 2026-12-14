// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { Actor } from "../../../../actor/Actor.ts";
import { RenderHints } from "../../../../actor/RenderHints.ts";
import type { ActorComponent } from "../../../../actor/ActorComponent.ts";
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
import type { ComponentDefinitions } from "../definitions/ComponentDefinitions.ts";
import { InstancePath } from "../InstancePath.ts";
import {
  ActorInstance,
  type InstanceRescope,
  type InstanceSources
} from "../ActorInstance.ts";
import { PrefabOverrides } from "../PrefabOverrides.ts";
import type {
  JSONObject,
  SceneActorFile,
  SceneAnchorFile,
  SceneComponentFile,
  SceneConnectionFile,
  SceneOverridesFile
} from "../SceneFile.ts";
import {
  NO_SCENE_PREFABS,
  NO_SCENE_TEMPLATES,
  type ScenePrefabs,
  type SceneTemplates
} from "../ScenePrefabs.ts";
import { writeSceneTransform } from "../sceneTransform.ts";
import { readSceneLayers } from "../sceneLayers.ts";
import { SceneAnchors } from "./SceneAnchors.ts";

export interface SceneInstanceOptions<
  TContext = WorldDefaultContext
> {
  world: World<any, TContext>;
  mode: SceneMode;
  components: ComponentDefinitions;
  assets: ComponentAssetResolver;
  /**
   * Scene files that prefab instances expand.
   */
  prefabs?: ScenePrefabs;
  templates?: SceneTemplates;
  /**
   * Id of the scene this instance builds, never expanded as a prefab.
   */
  sceneId?: string;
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
  actorId: string;
  entry: SceneComponentFile;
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
  #sources: InstanceSources;
  #chain: readonly string[];
  #logger: Logger;
  #actors = new Map<string, Actor<TContext>>();
  #ids = new Map<Actor<TContext>, string>();
  #components = new Map<string, SceneInstanceComponent>();
  #held = new Map<string, HeldComponent>();
  #previewed = new Set<string>();
  #instances = new Map<string, ActorInstance>();
  #anchors = new SceneAnchors(
    () => this.emit("anchorsChange")
  );

  constructor(
    options: SceneInstanceOptions<TContext>
  ) {
    super();
    this.#world = options.world;
    this.#mode = options.mode;
    this.#previewing = options.previewing ?? (() => false);
    this.#definitions = options.components;
    this.#assets = options.assets;
    this.#sources = {
      prefabs: options.prefabs ?? NO_SCENE_PREFABS,
      templates: options.templates ?? NO_SCENE_TEMPLATES,
      sceneId: options.sceneId
    };
    this.#chain = options.sceneId === undefined ? [] : [options.sceneId];
    this.#logger = options.world.logger.child({
      namespace: "ecs.scene-instance"
    });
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
    return this.#components.get(id)?.component ?? null;
  }

  components(): IterableIterator<SceneInstanceComponent> {
    return this.#components.values();
  }

  * previewedComponents(): IterableIterator<SceneInstanceComponent> {
    for (const id of this.#previewed) {
      const built = this.#components.get(id);
      if (built !== undefined) {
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

  * expandedActors(
    instanceId: string
  ): IterableIterator<SceneActorFile> {
    for (const file of this.#instances.get(instanceId)?.expanded.values() ?? []) {
      yield file;
      yield* this.expandedActors(file.id);
    }
  }

  expandedActor(
    id: string
  ): SceneActorFile | null {
    const path = InstancePath.parse(id);
    const owner = path === null ? undefined : this.#instances.get(path.ownerId);

    return owner?.expanded.get(id) ?? null;
  }

  expandedComponent(
    id: string
  ): SceneComponentFile | null {
    const held = this.#held.get(id);
    if (held === undefined) {
      return null;
    }

    const root = this.#instances.get(held.actorId)?.components.get(id);
    if (root !== undefined) {
      return root;
    }

    const actor = this.expandedActor(held.actorId);

    return actor?.components.find((component) => component.id === id) ?? null;
  }

  instanceComponents(
    instanceId: string
  ): IterableIterator<SceneComponentFile> {
    return this.#instances.get(instanceId)?.components.values() ?? [].values();
  }

  instanceActors(
    instanceId: string
  ): IterableIterator<SceneActorFile> {
    return this.#instances.get(instanceId)?.expanded.values() ?? [].values();
  }

  * prefabSceneIds(): IterableIterator<string> {
    const sceneIds = new Set<string>();
    for (const { origin: { sceneId } } of this.#instances.values()) {
      if (sceneId !== null) {
        sceneIds.add(sceneId);
      }
    }

    yield* sceneIds;
  }

  add(
    files: Iterable<SceneActorFile>
  ): void {
    this.#add(files, this.#chain);
  }

  override(
    instanceId: string,
    overrides: Readonly<SceneOverridesFile> | undefined
  ): void {
    const instance = this.#instances.get(instanceId);
    if (instance !== undefined) {
      this.#override(instance, PrefabOverrides.from(overrides));
    }
  }

  refresh(
    sceneId: string
  ): void {
    this.#refresh(({ origin }) => origin.sceneId === sceneId);
  }

  refreshTemplate(
    templateId: string
  ): void {
    this.#refresh(
      ({ origin }) => origin.kind === "template" &&
        origin.sceneId === null &&
        origin.templateId === templateId
    );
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
    actor.destroy();

    for (const removed of subtree) {
      const removedId = this.#ids.get(removed);
      if (removedId !== undefined) {
        this.#ids.delete(removed);
        this.#actors.delete(removedId);
        this.#instances.delete(removedId);
      }
    }
    for (const [componentId, built] of this.#components) {
      if (!this.#actors.has(built.actorId)) {
        this.#forgetComponent(componentId);
      }
    }
    for (const [componentId, { actorId }] of this.#held) {
      if (!this.#actors.has(actorId)) {
        this.#held.delete(componentId);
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
    this.#held.delete(id);
    const built = this.#components.get(id);
    if (built !== undefined) {
      built.component.destroy();
      this.#forgetComponent(id);
    }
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
    const users = [...this.#held.values()].filter(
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
    const previewable = [...this.#held.values()].filter(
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
    const component = this.#components.get(id)?.component;
    const held = this.#held.get(id);
    if (
      component === undefined ||
      held === undefined ||
      !this.#definitions.apply(component, type, data)
    ) {
      return false;
    }

    this.#held.set(id, {
      actorId: held.actorId,
      entry: {
        ...held.entry,
        data
      }
    });

    return true;
  }

  clear(): void {
    for (const actor of this.#actors.values()) {
      if (actor.parent === null || !this.#ids.has(actor.parent)) {
        actor.destroy();
      }
    }
    for (const id of [...this.#components.keys()]) {
      this.#forgetComponent(id);
    }
    this.#held.clear();
    this.#anchors.clear();
    this.#actors.clear();
    this.#ids.clear();
    this.#instances.clear();
  }

  #add(
    files: Iterable<SceneActorFile>,
    chain: readonly string[]
  ): void {
    const kept = new Set<string>();

    for (const file of files) {
      if (this.#actors.has(file.id)) {
        this.#logger.warn("Duplicate actor id skipped", { id: file.id });
        continue;
      }

      const live = this.#world.sceneManager.actors.find(file.id);
      if (
        (file.parentId !== null && kept.has(file.parentId)) ||
        (live !== null && !live.pendingForDestruction)
      ) {
        kept.add(file.id);
        continue;
      }

      const parent = file.parentId === null ?
        null :
        this.#actors.get(file.parentId);
      if (parent === undefined) {
        this.#logger.warn("Actor without a built parent skipped", {
          id: file.id,
          parentId: file.parentId
        });
        continue;
      }

      this.#buildActor(file, parent, live === null, chain);
    }
  }

  #refresh(
    matches: (instance: ActorInstance) => boolean
  ): void {
    const matched = [...this.#instances.values()].filter(matches);

    const stale: string[] = [];
    for (const instance of matched) {
      const rescope = instance.reload(this.#sources);
      if (rescope === null) {
        stale.push(instance.id);
      }
      else {
        this.#applyRescope(instance.id, rescope);
      }
    }

    for (const id of stale) {
      this.#collapse(id);
    }
    const outermostIds = stale.filter((id) => this.#instances.has(id));
    for (const id of outermostIds) {
      this.#expand(id);
    }
  }

  #expand(
    instanceId: string
  ): void {
    const instance = this.#instances.get(instanceId);
    if (instance === undefined) {
      return;
    }
    if (instance.cyclic) {
      this.#logger.warn("Prefab cycle skipped", {
        id: instanceId,
        key: instance.key
      });

      return;
    }

    const expansion = instance.expand(this.#sources);
    const actor = this.#actors.get(instanceId);
    if (expansion !== null && actor !== undefined) {
      this.#buildComponents(instanceId, actor, expansion.components);
      this.#add(expansion.actors, instance.innerChain);
      instance.retain((id) => this.#actors.has(id));
    }
  }

  #collapse(
    instanceId: string
  ): void {
    const collapsed = this.#instances.get(instanceId)?.collapse();
    for (const id of collapsed?.componentIds ?? []) {
      this.removeComponent(id);
    }
    for (const id of collapsed?.actorIds ?? []) {
      this.remove(id);
    }
  }

  #override(
    instance: ActorInstance,
    overrides: PrefabOverrides
  ): void {
    this.#applyRescope(instance.id, instance.rescope(overrides));
  }

  #applyRescope(
    instanceId: string,
    rescope: InstanceRescope
  ): void {
    for (const { previous, scoped } of rescope.components) {
      this.#overrideComponent(instanceId, previous, scoped);
    }
    for (const { previous, scoped } of rescope.actors) {
      this.write(scoped.id, scoped);
      for (const [index, entry] of scoped.components.entries()) {
        this.#overrideComponent(scoped.id, previous.components[index], entry);
      }

      const nested = this.#instances.get(scoped.id);
      if (nested !== undefined) {
        this.#override(nested, PrefabOverrides.from(scoped.overrides));
      }
    }
  }

  #overrideComponent(
    actorId: string,
    previous: SceneComponentFile,
    entry: SceneComponentFile
  ): void {
    if (!sameJSON(previous.assets, entry.assets)) {
      this.rebuildComponent(actorId, entry);
    }
    else if (
      !sameJSON(previous.data, entry.data) &&
      !this.applyComponent(entry.id, entry.type, entry.data)
    ) {
      this.rebuildComponent(actorId, entry);
    }
  }

  #buildActor(
    file: SceneActorFile,
    parent: Actor<TContext> | null,
    restoreId: boolean,
    chain: readonly string[]
  ): void {
    const instance = ActorInstance.parse(file, chain);
    const actor = new Actor<TContext>(this.#world, {
      name: file.name,
      parent,
      visible: file.visible,
      layers: readSceneLayers(file),
      persistentId: restoreId ? file.id : undefined,
      render: this.#renderHints(file, parent, instance)
    });
    this.#seat(actor, parent, file.anchor);
    writeSceneTransform(actor.transform, file.transform);
    this.#actors.set(file.id, actor);
    this.#ids.set(actor, file.id);

    this.#buildComponents(file.id, actor, file.components);

    if (instance !== null) {
      this.#instances.set(file.id, instance);
      this.#expand(file.id);
    }
  }

  #renderHints(
    file: SceneActorFile,
    parent: Actor<TContext> | null,
    instance: ActorInstance | null
  ): RenderHints | undefined {
    if (this.#mode !== "play") {
      return undefined;
    }

    return (parent?.render ?? RenderHints.NONE)
      .inherit(file.render)
      .inherit(instance?.renderHints(this.#sources));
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
        const held = this.#held.get(id);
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
    this.#held.set(entry.id, {
      actorId,
      entry
    });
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
      resolver: this.#assets
    });
    if (component !== null) {
      const built: SceneInstanceComponent = {
        id: entry.id,
        actorId,
        component,
        preview: preview && this.#previewable(entry),
        connections: entry.connections ?? []
      };
      this.#components.set(entry.id, built);
      if (built.preview) {
        this.#previewed.add(entry.id);
      }
      const anchors = this.#definitions.anchors(component);
      if (anchors !== null) {
        this.#anchors.provide(entry.id, actor, anchors);
      }
      this.emit("componentBuilt", built);
    }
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
    const built = this.#components.get(id);
    if (built !== undefined) {
      this.#components.delete(id);
      this.#previewed.delete(id);
      this.#anchors.forget(id);
      this.emit("componentDropped", built.component);
    }
  }
}

function sameJSON(
  left: unknown,
  right: unknown
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
