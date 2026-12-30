// Import Internal Dependencies
import type { RenderHintsJSON } from "../../../actor/RenderHints.ts";
import type { Logger } from "../../Logger.ts";
import { InstancePath } from "./InstancePath.ts";
import { InstanceScope } from "./InstanceScope.ts";
import { PrefabOverrides } from "./PrefabOverrides.ts";
import type {
  SceneActorFile,
  SceneComponentFile,
  SceneOverridesFile
} from "./SceneFile.ts";
import {
  sceneTemplates,
  type ScenePrefabFile,
  type ScenePrefabs,
  type SceneTemplates
} from "./ScenePrefabs.ts";

// CONSTANTS
const kSceneKind = "scene";

export interface SceneExpansionSources {
  /**
   * Scene files that prefab instances expand.
   */
  prefabs?: ScenePrefabs;
  /**
   * Templates of the expanded scene itself.
   */
  templates?: SceneTemplates;
  /**
   * Id of the expanded scene, never expanded inside itself.
   */
  sceneId?: string;
}

export interface SceneExpansionReader {
  actor(
    id: string
  ): SceneActorFile | null;
  component(
    id: string
  ): SceneComponentFile | null;
  actors(
    instanceId: string
  ): IterableIterator<SceneActorFile>;
  ownActors(
    instanceId: string
  ): IterableIterator<SceneActorFile>;
  ownComponents(
    instanceId: string
  ): IterableIterator<SceneComponentFile>;
  sceneIds(): IterableIterator<string>;
}

export interface ExpandedComponentChange {
  actorId: string;
  entry: SceneComponentFile;
  rebuild: boolean;
}

export interface ExpansionChanges {
  actors: SceneActorFile[];
  components: ExpandedComponentChange[];
}

export type InstanceRefresh =
  | { kind: "changed"; changes: ExpansionChanges; }
  | { kind: "stale"; instanceId: string; };

export interface CollapsedInstance {
  rootIds: string[];
  componentIds: string[];
}

export interface ExpansionVisitor {
  accepts(
    file: SceneActorFile
  ): boolean;
  addActor(
    file: SceneActorFile
  ): void;
  addTemplateComponents(
    instanceId: string,
    entries: Iterable<SceneComponentFile>
  ): void;
}

type InstanceOrigin =
  | { kind: "prefab"; sceneId: string; }
  | { kind: "template"; templateId: string; sceneId: string | null; };

interface InstanceSource {
  components: readonly SceneComponentFile[];
  actors: readonly SceneActorFile[];
  render?: RenderHintsJSON;
}

class Instance {
  static parse(
    file: Readonly<SceneActorFile>,
    chain: readonly string[]
  ): Instance | null {
    const { prefab, template } = file;
    if (prefab !== undefined) {
      return new Instance(file, chain, prefab.id, {
        kind: "prefab",
        sceneId: prefab.id
      });
    }
    if (template === undefined) {
      return null;
    }

    const sceneId = template.scene?.id ?? null;

    return new Instance(file, chain, `${sceneId ?? ""}#${template.id}`, {
      kind: "template",
      templateId: template.id,
      sceneId
    });
  }

  readonly id: string;
  readonly origin: InstanceOrigin;
  readonly key: string;
  readonly cyclic: boolean;
  readonly innerChain: readonly string[];
  actors = new Map<string, SceneActorFile>();
  components = new Map<string, SceneComponentFile>();

  #scope: InstanceScope;
  #overrides: PrefabOverrides;
  #source: InstanceSource | null = null;
  #shape: string | null = null;

  constructor(
    file: Readonly<SceneActorFile>,
    chain: readonly string[],
    key: string,
    origin: InstanceOrigin
  ) {
    this.id = file.id;
    this.origin = origin;
    this.key = key;
    this.cyclic = chain.includes(key);
    this.innerChain = [...chain, key];
    this.#scope = InstanceScope.from(file);
    this.#overrides = PrefabOverrides.from(file.overrides);
  }

  open(
    source: InstanceSource | null
  ): void {
    this.#source = source;
    this.#shape = null;
    this.actors = new Map(
      this.#scopedActors().map((file) => [file.id, file])
    );
    this.components = new Map(
      this.#scopedComponents().map((entry) => [entry.id, entry])
    );
  }

  root(
    file: SceneActorFile
  ): SceneActorFile {
    const render = this.#source?.render;

    return {
      ...file,
      components: [...this.components.values(), ...file.components],
      ...render === undefined ? {} : {
        render: {
          ...file.render,
          ...render
        }
      }
    };
  }

  replaceSource(
    source: InstanceSource | null
  ): boolean {
    if (source === null || this.#source === null) {
      return false;
    }

    this.#shape ??= describeShape(this.#source);
    if (describeShape(source) !== this.#shape) {
      return false;
    }
    this.#source = source;

    return true;
  }

  override(
    overrides: Readonly<SceneOverridesFile> | undefined
  ): void {
    this.#overrides = PrefabOverrides.from(overrides);
  }

  rescope(
    changes: ExpansionChanges
  ): SceneActorFile[] {
    for (const entry of this.#scopedComponents()) {
      const previous = this.components.get(entry.id);
      if (previous !== undefined) {
        this.components.set(entry.id, entry);
        this.#compare(this.id, previous, entry, changes);
      }
    }

    const rescoped: SceneActorFile[] = [];
    for (const file of this.#scopedActors()) {
      const previous = this.actors.get(file.id);
      if (previous !== undefined) {
        this.actors.set(file.id, file);
        rescoped.push(file);
        for (const [index, entry] of file.components.entries()) {
          this.#compare(file.id, previous.components[index], entry, changes);
        }
      }
    }
    changes.actors.push(...rescoped);

    return rescoped;
  }

  #compare(
    actorId: string,
    previous: SceneComponentFile,
    entry: SceneComponentFile,
    changes: ExpansionChanges
  ): void {
    const rebuild = JSON.stringify([previous.assets, previous.bindings]) !==
      JSON.stringify([entry.assets, entry.bindings]);
    if (
      rebuild ||
      JSON.stringify(previous.data) !== JSON.stringify(entry.data)
    ) {
      changes.components.push({
        actorId,
        entry,
        rebuild
      });
    }
  }

  #scopedComponents(): SceneComponentFile[] {
    return (this.#source?.components ?? []).map(
      (component) => this.#overrides.scopeComponent(component, this.#scope)
    );
  }

  #scopedActors(): SceneActorFile[] {
    const { sceneId } = this.origin;

    return (this.#source?.actors ?? []).map((actor) => {
      const file = this.#overrides.scope(actor, this.#scope);
      const { template } = file;
      if (sceneId === null || template === undefined || template.scene !== undefined) {
        return file;
      }

      return {
        ...file,
        template: {
          ...template,
          scene: {
            id: sceneId,
            kind: kSceneKind
          }
        }
      };
    });
  }
}

export class SceneExpansion implements SceneExpansionReader {
  #sources: SceneExpansionSources;
  #logger: Logger | null;
  #instances = new Map<string, Instance>();

  constructor(
    sources: SceneExpansionSources,
    logger: Logger | null = null
  ) {
    this.#sources = sources;
    this.#logger = logger;
  }

  actor(
    id: string
  ): SceneActorFile | null {
    return this.#owner(id)?.actors.get(id) ?? null;
  }

  component(
    id: string
  ): SceneComponentFile | null {
    const owner = this.#owner(id);
    const own = owner?.components.get(id);
    if (own !== undefined) {
      return own;
    }

    for (const { components } of owner?.actors.values() ?? []) {
      const found = components.find((component) => component.id === id);
      if (found !== undefined) {
        return found;
      }
    }

    return null;
  }

  * actors(
    instanceId: string
  ): IterableIterator<SceneActorFile> {
    for (const file of this.ownActors(instanceId)) {
      yield file;
      yield* this.actors(file.id);
    }
  }

  ownActors(
    instanceId: string
  ): IterableIterator<SceneActorFile> {
    return this.#instances.get(instanceId)?.actors.values() ?? [].values();
  }

  ownComponents(
    instanceId: string
  ): IterableIterator<SceneComponentFile> {
    return this.#instances.get(instanceId)?.components.values() ?? [].values();
  }

  sceneIds(): IterableIterator<string> {
    const sceneIds = new Set<string>();
    for (const { origin: { sceneId } } of this.#instances.values()) {
      if (sceneId !== null) {
        sceneIds.add(sceneId);
      }
    }

    return sceneIds.values();
  }

  expand(
    files: Iterable<SceneActorFile>,
    visitor: ExpansionVisitor
  ): void {
    const { sceneId } = this.#sources;
    this.#expand(files, sceneId === undefined ? [] : [sceneId], visitor);
  }

  expandAgain(
    instanceId: string,
    visitor: ExpansionVisitor
  ): void {
    const instance = this.#instances.get(instanceId);
    if (instance !== undefined) {
      instance.open(this.#find(instance));
      visitor.addTemplateComponents(instanceId, instance.components.values());
      this.#expandInside(instance, visitor);
    }
  }

  collapse(
    instanceId: string
  ): CollapsedInstance {
    const collapsed: CollapsedInstance = {
      rootIds: [],
      componentIds: Array.from(this.ownComponents(instanceId), ({ id }) => id)
    };
    for (const { id, parentId } of this.ownActors(instanceId)) {
      if (parentId === instanceId) {
        collapsed.rootIds.push(id);
      }
    }
    this.#instances.get(instanceId)?.open(null);

    return collapsed;
  }

  override(
    instanceId: string,
    overrides: Readonly<SceneOverridesFile> | undefined
  ): ExpansionChanges {
    const changes: ExpansionChanges = {
      actors: [],
      components: []
    };
    const instance = this.#instances.get(instanceId);
    if (instance !== undefined) {
      instance.override(overrides);
      this.#rescope(instance, changes);
    }

    return changes;
  }

  refreshScene(
    sceneId: string
  ): IterableIterator<InstanceRefresh> {
    return this.#refresh((origin) => origin.sceneId === sceneId);
  }

  refreshTemplate(
    templateId: string
  ): IterableIterator<InstanceRefresh> {
    return this.#refresh(
      (origin) => origin.kind === "template" &&
        origin.sceneId === null &&
        origin.templateId === templateId
    );
  }

  forget(
    instanceId: string
  ): void {
    this.#instances.delete(instanceId);
  }

  clear(): void {
    this.#instances.clear();
  }

  #owner(
    id: string
  ): Instance | undefined {
    const path = InstancePath.parse(id);

    return path === null ? undefined : this.#instances.get(path.ownerId);
  }

  #expand(
    files: Iterable<SceneActorFile>,
    chain: readonly string[],
    visitor: ExpansionVisitor,
    owner?: Instance
  ): void {
    for (const file of files) {
      if (!visitor.accepts(file)) {
        owner?.actors.delete(file.id);
        continue;
      }

      const instance = Instance.parse(file, chain);
      if (instance === null) {
        visitor.addActor(file);
      }
      else {
        instance.open(this.#find(instance));
        this.#instances.set(file.id, instance);
        visitor.addActor(instance.root(file));
        this.#expandInside(instance, visitor);
      }
    }
  }

  #expandInside(
    instance: Instance,
    visitor: ExpansionVisitor
  ): void {
    if (instance.cyclic) {
      this.#logger?.warn("Prefab cycle skipped", {
        id: instance.id,
        key: instance.key
      });
    }
    else {
      this.#expand(
        [...instance.actors.values()],
        instance.innerChain,
        visitor,
        instance
      );
    }
  }

  * #refresh(
    matches: (origin: InstanceOrigin) => boolean
  ): IterableIterator<InstanceRefresh> {
    const stale: string[] = [];

    for (const instance of this.#instances.values()) {
      if (
        !matches(instance.origin) ||
        stale.some((id) => instance.id.startsWith(InstancePath.join(id, "")))
      ) {
        continue;
      }

      if (instance.replaceSource(this.#find(instance))) {
        const changes: ExpansionChanges = {
          actors: [],
          components: []
        };
        this.#rescope(instance, changes);
        yield {
          kind: "changed",
          changes
        };
      }
      else {
        stale.push(instance.id);
        yield {
          kind: "stale",
          instanceId: instance.id
        };
      }
    }
  }

  #rescope(
    instance: Instance,
    changes: ExpansionChanges
  ): void {
    for (const file of instance.rescope(changes)) {
      const nested = this.#instances.get(file.id);
      if (nested !== undefined) {
        nested.override(file.overrides);
        this.#rescope(nested, changes);
      }
    }
  }

  #find(
    instance: Instance
  ): InstanceSource | null {
    if (instance.cyclic) {
      return null;
    }

    const { origin } = instance;
    const { prefabs, templates, sceneId } = this.#sources;
    if (origin.kind === "prefab") {
      const scene = prefabs?.find(origin.sceneId) ?? null;

      return scene === null ? null : {
        components: [],
        actors: scene.actors
      };
    }
    if (origin.sceneId === null || origin.sceneId === sceneId) {
      return templates?.find(origin.templateId) ?? null;
    }

    return prefabs?.find(origin.sceneId)?.templates?.find(
      ({ id }) => id === origin.templateId
    ) ?? null;
  }
}

export function expandedSceneFile(
  file: Readonly<ScenePrefabFile>,
  prefabs?: ScenePrefabs,
  sceneId?: string
): SceneActorFile[] {
  const expanded: SceneActorFile[] = [];
  const expansion = new SceneExpansion({
    prefabs,
    templates: sceneTemplates(file),
    sceneId
  });
  expansion.expand(file.actors, {
    accepts: () => true,
    addActor: (actor) => {
      expanded.push(actor);
    },
    addTemplateComponents: () => undefined
  });

  return expanded;
}

function describeShape(
  source: InstanceSource
): string {
  return JSON.stringify([
    source.components.map(describeComponent),
    source.actors.map((file) => [
      file.id,
      file.parentId,
      file.anchor ?? null,
      file.prefab ?? null,
      file.template ?? null,
      file.components.map(describeComponent)
    ])
  ]);
}

function describeComponent(
  component: Readonly<SceneComponentFile>
): unknown {
  return [component.id, component.type, component.connections ?? null];
}
