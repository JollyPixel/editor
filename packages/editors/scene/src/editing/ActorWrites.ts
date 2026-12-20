// Import Third-party Dependencies
import type {
  AssetReferenceJSON,
  ComponentChange,
  OverrideEntry,
  SceneActorOverrideJSON,
  SceneBindingJSON,
  SceneDocument,
  SceneRenderHintsJSON,
  SceneTransformPatch
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { SceneAccess } from "../access/SceneAccess.ts";

export class ActorWrites {
  #document: SceneDocument;
  #access: Pick<SceneAccess, "can">;

  constructor(
    document: SceneDocument,
    access: Pick<SceneAccess, "can">
  ) {
    this.#document = document;
    this.#access = access;
  }

  canWriteActor(
    id: string,
    {
      name,
      visible,
      layers,
      transform = {}
    }: SceneActorOverrideJSON
  ): boolean {
    const touchesNode = name !== undefined || visible !== undefined || layers !== undefined;
    const touchesTransform = Object.keys(transform).length > 0;

    return (!touchesNode || this.#access.can("hierarchy", id)) &&
      (!touchesTransform || this.canTransform(id));
  }

  canTransform(
    id: string
  ): boolean {
    return this.#access.can("transforms", id) && this.#document.tree.template(id) === undefined;
  }

  canTransformInViewport(
    id: string
  ): boolean {
    return this.canTransform(id) && !this.#document.tree.isLocked(id);
  }

  canWriteComponent(
    id: string
  ): boolean {
    return this.#access.can("components", id);
  }

  canApply(
    override: OverrideEntry
  ): boolean {
    return override.group === "actors" ?
      this.canWriteActor(override.path, override.entry) :
      this.canWriteComponent(override.path);
  }

  rename(
    id: string,
    name: string
  ): boolean {
    return this.canWriteActor(id, { name }) && this.#document.rename(id, name);
  }

  changeVisibility(
    id: string,
    visible: boolean
  ): boolean {
    return this.canWriteActor(id, { visible }) && this.#document.changeVisibility(id, visible);
  }

  changeLayers(
    id: string,
    layers: number
  ): boolean {
    return this.canWriteActor(id, { layers }) && this.#document.changeLayers(id, layers);
  }

  changeRender(
    id: string,
    render: SceneRenderHintsJSON
  ): boolean {
    return this.#access.can("hierarchy", id) && this.#document.changeRender(id, render);
  }

  transform(
    id: string,
    transform: SceneTransformPatch
  ): boolean {
    return this.canWriteActor(id, { transform }) && this.#document.transform(id, transform);
  }

  changeComponent(
    id: string,
    change: ComponentChange
  ): boolean {
    return this.canWriteComponent(id) && this.#document.changeComponent(id, change);
  }

  changeComponentAssets(
    id: string,
    assets: Record<string, AssetReferenceJSON | null>
  ): boolean {
    return this.canWriteComponent(id) && this.#document.changeComponentAssets(id, assets);
  }

  changeComponentBindings(
    id: string,
    bindings: Record<string, SceneBindingJSON | null>
  ): boolean {
    return this.canWriteComponent(id) && this.#document.changeComponentBindings(id, bindings);
  }

  apply(
    override: OverrideEntry
  ): boolean {
    return this.canApply(override) && this.#document.applyOverrideEntry(override);
  }
}
