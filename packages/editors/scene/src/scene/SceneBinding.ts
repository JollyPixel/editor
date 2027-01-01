// Import Third-party Dependencies
import * as THREE from "three";
import {
  Systems,
  type Actor,
  type ActorComponent
} from "@jolly-pixel/ecs";
import {
  findActor
} from "@jolly-pixel/backend.three";
import {
  ComponentChange,
  ownedCopy,
  SceneGameExport,
  type SceneActorJSON,
  type SceneActorView,
  type SceneAnchorJSON,
  type SceneChange,
  type SceneComponentView,
  type SceneDocument,
  type SceneTemplateGameJSON,
  type SceneEnvironmentJSON,
  type SceneTransformPatch
} from "@jolly-pixel/asset.scene/client";
import type { ContentBounds } from "@jolly-pixel/asset.scene/contract";
import { computeLocalBoundingBox } from "@jolly-pixel/three";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  drawnMeshes,
  type DrawnMesh
} from "./drawnMeshes.ts";
import { SceneBatches } from "./SceneBatches.ts";
import type { PrefabScenes } from "./PrefabScenes.ts";
import { lineage } from "./sceneTransform.ts";
import type { ScenePreview } from "../features/preview/ScenePreview.ts";
import type { TemplateIsolation } from "../state/TemplateIsolation.ts";

export interface SceneEnvironmentTarget {
  link(environment: SceneEnvironmentJSON): void;
}

export interface SceneBindingOptions {
  world: Systems.World;
  document: SceneDocument;
  components: Systems.ComponentDefinitions;
  assets: Systems.ComponentAssetResolver;
  environment: SceneEnvironmentTarget;
  prefabs: Pick<PrefabScenes, "find" | "subscribe" | "retain" | "prefab">;
  isolation: Pick<TemplateIsolation, "templateId" | "subscribe">;
  preview: Pick<ScenePreview, "previews" | "paused" | "subscribe">;
  sceneId: string;
}

interface PickTarget {
  readonly actorId: string;
  readonly bounds: () => THREE.Box3;
}

export interface BoundComponent {
  component: ActorComponent<any>;
  actorId: string;
}

export type SceneBindingEvents = {
  assetsChange: () => void;
  actorsChange: () => void;
  frameChange: () => void;
  componentBuilt: (bound: BoundComponent) => void;
  componentDropped: (component: ActorComponent<any>) => void;
  anchorsChange: () => void;
};

export class SceneBinding
  extends Emitter<SceneBindingEvents>
  implements Systems.SceneAnchorsReader {
  readonly #batches: SceneBatches;
  #drawCalls: number | null = null;
  #batchCount = 0;
  #world: Systems.World;
  #document: SceneDocument;
  #game: SceneGameExport;
  #instance: Systems.SceneInstance;
  #environment: SceneEnvironmentTarget;
  #prefabs: Pick<PrefabScenes, "retain">;
  #isolation: Pick<TemplateIsolation, "templateId">;
  #preview: Pick<ScenePreview, "previews" | "paused">;
  #templateFiles = new Map<string, SceneTemplateGameJSON | null>();
  #pickTargets = new Map<THREE.Object3D, PickTarget>();
  #unsubscribe: (() => void)[];

  #onChange = (
    change: SceneChange
  ): void => {
    this.#templateFiles.clear();
    this.#applyChange(change);
    this.#refreshTemplates(change.image.footprint.templateIds(this.#document.tree));
    this.#world.invalidate();
  };

  #rebuild = (): void => {
    this.#templateFiles.clear();
    this.#clear();
    this.#buildActors(this.#document.tree.nodeIds());
    this.#environment.link(this.#document.tree.environment);
    this.#world.invalidate();
  };

  #onPrefabChange = (
    sceneId: string
  ): void => {
    this.#instance.refresh(sceneId);
    this.#forgetPickTargets();
    this.#actorsChanged();
    this.#world.invalidate();
  };

  constructor(
    options: SceneBindingOptions
  ) {
    super();
    this.#world = options.world;
    this.#document = options.document;
    this.#game = new SceneGameExport(options.document.tree);
    this.#environment = options.environment;
    this.#prefabs = options.prefabs;
    this.#isolation = options.isolation;
    this.#preview = options.preview;
    this.#instance = new Systems.SceneInstance({
      world: options.world,
      mode: "edit",
      components: options.components,
      assets: options.assets,
      prefabs: options.prefabs,
      templates: {
        find: (templateId) => this.#templateFile(templateId)
      },
      sceneId: options.sceneId,
      previewing: (actorId) => options.preview.previews(actorId)
    });
    this.#batches = new SceneBatches(this.#world, this.#instance, options.prefabs);
    this.#instance.on("componentBuilt", (built) => {
      if (built.preview && this.#preview.paused) {
        built.component.needUpdate = false;
      }
      this.emit("componentBuilt", built);
    });
    this.#instance.on("componentDropped", (component) => {
      this.emit("componentDropped", component);
    });
    this.#instance.on("anchorsChange", () => {
      this.emit("anchorsChange");
      this.#world.invalidate();
    });

    this.#rebuild();
    this.#document.on("change", this.#onChange);
    this.#document.on("reset", this.#rebuild);
    this.#unsubscribe = [
      options.prefabs.subscribe("change", this.#onPrefabChange),
      options.isolation.subscribe("change", this.#rebuild),
      options.preview.subscribe("restart", (actorIds) => this.#restartPreview(actorIds)),
      options.preview.subscribe("change", () => this.#pausePreview()),
      options.world.keepAlive(
        () => !this.#preview.paused && !this.#instance.previewedComponents().next().done
      )
    ];
  }

  actor(
    id: string
  ): Actor | null {
    return this.#instance.actor(id);
  }

  component(
    id: string
  ): ActorComponent<any> | null {
    return this.#instance.component(id);
  }

  components(): IterableIterator<Systems.SceneInstanceComponent> {
    return this.#instance.components();
  }

  anchors(
    actorId: string
  ): IterableIterator<Systems.SceneActorAnchor> {
    return this.#instance.anchors(actorId);
  }

  findAnchor(
    actorId: string,
    anchor: SceneAnchorJSON
  ): Systems.ComponentAnchor | null {
    return this.#instance.findAnchor(actorId, anchor);
  }

  expandedActors(
    instanceId: string
  ): IterableIterator<SceneActorView> {
    return this.#instance.expansion.actors(instanceId);
  }

  expandedActor(
    id: string
  ): SceneActorView | null {
    return this.#instance.expansion.actor(id);
  }

  instanceComponents(
    instanceId: string
  ): IterableIterator<SceneComponentView> {
    return this.#instance.expansion.ownComponents(instanceId);
  }

  instanceActors(
    instanceId: string
  ): IterableIterator<SceneActorView> {
    return this.#instance.expansion.ownActors(instanceId);
  }

  actorEntry(
    id: string
  ): SceneActorView | null {
    return this.#document.tree.actor(id) ?? this.expandedActor(id);
  }

  componentEntry(
    id: string
  ): SceneComponentView | null {
    return this.#document.tree.component(id) ?? this.#instance.expansion.component(id);
  }

  * lineage(
    id: string | null
  ): IterableIterator<SceneActorView> {
    const { tree } = this.#document;
    let currentId = id;
    while (currentId !== null && !tree.has(currentId)) {
      const inner = this.expandedActor(currentId);
      if (inner === null) {
        return;
      }
      yield inner;
      currentId = inner.parentId;
    }

    yield* lineage(tree, currentId);
  }

  worldBounds(
    ids: Iterable<string>
  ): THREE.Box3 {
    const bounds = new THREE.Box3();
    const liveIds = new Set([...ids].flatMap((nodeId) => this.#liveActorIds(nodeId)));
    for (const id of liveIds) {
      const actor = this.#instance.actor(id);
      if (actor !== null) {
        bounds.expandByObject(actor.node.object3D);
        bounds.expandByPoint(actor.transform.global.position);
      }
    }
    for (const target of this.#pickTargets.values()) {
      if (liveIds.has(target.actorId)) {
        bounds.union(target.bounds());
      }
    }

    return bounds;
  }

  contentBounds(
    actorId: string
  ): ContentBounds | null {
    const actor = this.#instance.actor(actorId);
    if (actor === null) {
      return null;
    }

    const bounds = computeLocalBoundingBox(actor.node.object3D, {
      include: (object) => object.visible && findActor(object) === actor
    });

    return bounds.isEmpty() ? null : {
      min: bounds.min,
      max: bounds.max
    };
  }

  get drawCalls(): number | null {
    return this.#drawCalls;
  }

  get batchCount(): number {
    return this.#batchCount;
  }

  recordFrame(
    calls: number
  ): void {
    const count = this.#world.sceneManager.graph.batches.batchCount;
    if (this.#drawCalls !== calls || this.#batchCount !== count) {
      this.#drawCalls = calls;
      this.#batchCount = count;
      this.emit("frameChange");
    }
  }

  * drawnMeshes(): IterableIterator<DrawnMesh> {
    const { tree } = this.#document;
    for (const { id } of tree.actors()) {
      const actor = tree.actorParentId(id) === null ? this.#instance.actor(id) : null;
      if (actor !== null) {
        yield* drawnMeshes(
          actor.node.object3D,
          (object) => this.#meshOwner(object),
          (object) => {
            const owner = findActor(object);

            return owner !== null && this.#batches.has(owner.node.object3D);
          }
        );
      }
    }
  }

  findActorId(
    object: THREE.Object3D
  ): string | null {
    let current: THREE.Object3D | null = object;
    while (current !== null) {
      const id = this.#nodeActorId(current) ??
        this.#pickTargets.get(current)?.actorId ??
        null;
      if (id !== null) {
        return this.#documentActorId(id);
      }
      current = current.parent;
    }

    return null;
  }

  addPickTarget(
    object: THREE.Object3D,
    actorId: string,
    bounds: PickTarget["bounds"] = () => new THREE.Box3()
  ): () => void {
    const target = { actorId, bounds };
    this.#pickTargets.set(object, target);

    return () => {
      if (this.#pickTargets.get(object) === target) {
        this.#pickTargets.delete(object);
      }
    };
  }

  previewTransform(
    id: string,
    patch: SceneTransformPatch
  ): void {
    this.#syncActor(id, patch);
    this.#world.invalidate();
  }

  previewComponent(
    id: string,
    change: ComponentChange
  ): void {
    if (this.#applyComponent(id, change)) {
      this.#world.invalidate();
    }
  }

  refreshAsset(
    assetId: string
  ): void {
    if (this.#instance.refreshAsset(assetId)) {
      this.#actorsChanged();
      this.#world.invalidate();
    }
    this.emit("assetsChange");
  }

  dispose(): void {
    this.#document.off("change", this.#onChange);
    this.#document.off("reset", this.#rebuild);
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
    this.#clear();
  }

  #documentActorId(
    id: string
  ): string | null {
    let current = this.#instance.actor(id);
    while (current !== null) {
      const actorId = this.#instance.actorId(current);
      if (actorId !== null && this.#document.tree.has(actorId)) {
        return actorId;
      }
      current = current.parent;
    }

    return null;
  }

  #meshOwner(
    object: THREE.Object3D
  ): string | null {
    const actor = findActor(object);
    const id = actor === null ? null : this.#instance.actorId(actor);

    return id === null ? null : this.#documentActorId(id);
  }

  #nodeActorId(
    object: THREE.Object3D
  ): string | null {
    const actor = findActor(object);

    return actor?.node.object3D === object ? this.#instance.actorId(actor) : null;
  }

  #applyChange(
    change: SceneChange
  ): void {
    const { command } = change;
    const { tree } = this.#document;

    switch (command.action) {
      case "node-added":
        this.#buildActors(command.nodes.map((node) => node.id));
        break;
      case "node-removed":
        for (const node of change.image.footprint.nodes) {
          this.#instance.remove(node.id);
        }
        this.#forgetPickTargets();
        this.#actorsChanged();
        break;
      case "node-moved":
        this.#placeNode(command.id);
        this.#actorsChanged();
        break;
      case "node-render-changed":
        this.#actorsChanged();
        break;
      case "node-renamed":
      case "actor-layers-changed":
        this.#syncActor(command.id);
        break;
      case "actor-transformed":
        if (this.#preview.previews(command.id)) {
          this.#restartPreview([command.id]);
        }
        else {
          this.#syncActor(command.id);
        }
        break;
      case "node-visibility":
        for (const id of this.#liveActorIds(command.id)) {
          this.#syncActor(id);
        }
        break;
      case "component-added":
      case "component-assets-changed":
      case "component-bindings-changed":
        this.#rebuildComponent(command.action === "component-added" ?
          command.component.id :
          command.id);
        break;
      case "component-removed":
        this.#instance.removeComponent(command.id);
        break;
      case "component-changed":
        this.#changeComponent(command.id);
        break;
      case "component-moved":
      case "connection-added":
      case "connection-changed":
      case "connection-removed":
        break;
      case "actor-overridden":
      case "component-overridden": {
        const overrides = tree.actor(command.id)?.overrides;
        this.#instance.override(
          command.id,
          overrides === undefined ? undefined : ownedCopy(overrides)
        );
        this.#actorsChanged();
        break;
      }
      case "environment-changed":
        this.#environment.link(tree.environment);
        break;
    }
  }

  #restartPreview(
    actorIds: readonly string[] | null
  ): void {
    const ids = actorIds ?? [...this.#instance.actorIds()];
    for (const id of ids) {
      this.#syncActor(id);
    }
    this.#instance.refreshPreview(ids);
    this.#world.invalidate();
  }

  #pausePreview(): void {
    const paused = this.#preview.paused;
    for (const { component } of this.#instance.previewedComponents()) {
      component.needUpdate = !paused;
    }
    this.#world.invalidate();
  }

  #templateFile(
    templateId: string
  ): SceneTemplateGameJSON | null {
    let file = this.#templateFiles.get(templateId);
    if (file === undefined) {
      file = this.#game.template(templateId) ?? null;
      this.#templateFiles.set(templateId, file);
    }

    return file;
  }

  #refreshTemplates(
    templateIds: ReadonlySet<string>
  ): void {
    if (templateIds.size === 0) {
      return;
    }

    for (const templateId of templateIds) {
      this.#instance.refreshTemplate(templateId);
    }
    this.#forgetPickTargets();
    this.#actorsChanged();
  }

  #actorsChanged(): void {
    this.#prefabs.retain(this.#instance.expansion.sceneIds());
    this.#batches.sync(this.#document.tree);
    this.emit("actorsChange");
  }

  #clear(): void {
    this.#batches.clear();
    this.#instance.clear();
    this.#pickTargets.clear();
  }

  #buildActors(
    ids: Iterable<string>
  ): void {
    const files: SceneActorJSON[] = [];
    for (const id of ids) {
      const file = this.#projected(id);
      if (file !== undefined) {
        files.push({
          ...file,
          visible: this.#shown(file)
        });
      }
    }

    this.#instance.add(files);
    this.#actorsChanged();
  }

  #projected(
    id: string
  ): SceneActorJSON | undefined {
    const { tree } = this.#document;
    const templateId = this.#isolation.templateId;
    if (templateId === null) {
      return this.#game.actor(id);
    }

    return tree.findTemplateId(id) === templateId ? this.#game.templateActor(id) : undefined;
  }

  #forgetPickTargets(): void {
    for (const [object, { actorId }] of this.#pickTargets) {
      if (this.#instance.actor(actorId) === null) {
        this.#pickTargets.delete(object);
      }
    }
  }

  #placeNode(
    id: string
  ): void {
    const { tree } = this.#document;
    for (const actorId of this.#liveActorIds(id)) {
      this.#instance.reparent(actorId, tree.actorParentId(actorId), tree.actor(actorId)?.anchor);
      this.#syncActor(actorId);
    }
  }

  #liveActorIds(
    id: string
  ): string[] {
    const { tree } = this.#document;

    return tree.folder(id) === undefined ?
      [id] :
      Array.from(tree.childActors(id), (actor) => actor.id);
  }

  #shown(
    file: SceneActorView
  ): boolean {
    return file.visible && !this.#document.tree.hiddenByFolder(file.id);
  }

  #syncActor(
    id: string,
    patch: SceneTransformPatch = {}
  ): void {
    const file = this.actorEntry(id);
    if (file === null) {
      return;
    }

    this.#instance.write(id, {
      ...file,
      visible: this.#shown(file),
      transform: {
        ...file.transform,
        ...patch
      }
    });
  }

  #rebuildComponent(
    id: string
  ): void {
    const entry = this.#document.tree.component(id);
    const ownerId = this.#document.tree.componentOwner(id);
    if (entry === undefined || ownerId === undefined) {
      this.#instance.removeComponent(id);

      return;
    }

    this.#instance.rebuildComponent(ownerId, ownedCopy(entry));
    if (this.#preview.previews(ownerId)) {
      this.#restartPreview([ownerId]);
    }
  }

  #changeComponent(
    id: string
  ): void {
    if (!this.#applyComponent(id, ComponentChange.NONE)) {
      this.#rebuildComponent(id);
    }
  }

  #applyComponent(
    id: string,
    change: ComponentChange
  ): boolean {
    const entry = this.componentEntry(id);

    return entry !== null && this.#instance.applyComponent(
      id,
      entry.type,
      ownedCopy(change.applyTo(entry.data))
    );
  }
}
