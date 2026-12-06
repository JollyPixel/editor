// Import Internal Dependencies
import type { RenderHintsJSON } from "../../../actor/RenderHints.ts";
import { PrefabOverrides } from "./PrefabOverrides.ts";
import type {
  SceneActorFile,
  SceneComponentFile,
  SceneTemplateReference
} from "./SceneFile.ts";
import type {
  ScenePrefabs,
  SceneTemplates
} from "./ScenePrefabs.ts";

export interface InstanceSources {
  prefabs: ScenePrefabs;
  templates: SceneTemplates;
  sceneId?: string;
}

export type InstanceOrigin =
  | { kind: "prefab"; sceneId: string; }
  | { kind: "template"; templateId: string; sceneId: string | null; };

export interface InstanceExpansion {
  components: SceneComponentFile[];
  actors: SceneActorFile[];
}

export interface FileRescope<TFile> {
  previous: TFile;
  scoped: TFile;
}

export interface InstanceRescope {
  actors: FileRescope<SceneActorFile>[];
  components: FileRescope<SceneComponentFile>[];
}

export interface InstanceCollapse {
  actorIds: readonly string[];
  componentIds: readonly string[];
}

// CONSTANTS
const kSceneKind = "scene";

class InstanceSource {
  static readonly EMPTY = new InstanceSource([], []);

  readonly components: readonly SceneComponentFile[];
  readonly actors: readonly SceneActorFile[];
  readonly render: RenderHintsJSON | undefined;
  #shape: string | null = null;

  constructor(
    components: readonly SceneComponentFile[],
    actors: readonly SceneActorFile[],
    render?: RenderHintsJSON
  ) {
    this.components = components;
    this.actors = actors;
    this.render = render;
  }

  sameShape(
    other: InstanceSource
  ): boolean {
    return this.#shapeKey() === other.#shapeKey();
  }

  #shapeKey(): string {
    this.#shape ??= JSON.stringify([
      this.components.map(componentShape),
      this.actors.map((file) => [
        file.id,
        file.parentId,
        file.anchor ?? null,
        file.prefab ?? null,
        file.template ?? null,
        file.components.map(componentShape)
      ])
    ]);

    return this.#shape;
  }
}

export class ActorInstance {
  static parse(
    file: Readonly<SceneActorFile>,
    chain: readonly string[]
  ): ActorInstance | null {
    const origin = instanceOrigin(file);

    return origin === null ?
      null :
      new ActorInstance(file.id, origin, chain, PrefabOverrides.from(file.overrides));
  }

  readonly id: string;
  readonly origin: InstanceOrigin;
  readonly chain: readonly string[];

  #overrides: PrefabOverrides;
  #source = InstanceSource.EMPTY;
  #expanded = new Map<string, SceneActorFile>();
  #components = new Map<string, SceneComponentFile>();
  #roots: readonly string[] = [];

  constructor(
    id: string,
    origin: InstanceOrigin,
    chain: readonly string[],
    overrides: PrefabOverrides
  ) {
    this.id = id;
    this.origin = origin;
    this.chain = chain;
    this.#overrides = overrides;
  }

  get key(): string {
    const { origin } = this;

    return origin.kind === "prefab" ?
      origin.sceneId :
      `${origin.sceneId ?? ""}#${origin.templateId}`;
  }

  get cyclic(): boolean {
    return this.chain.includes(this.key);
  }

  get innerChain(): readonly string[] {
    return [...this.chain, this.key];
  }

  get expanded(): ReadonlyMap<string, SceneActorFile> {
    return this.#expanded;
  }

  get components(): ReadonlyMap<string, SceneComponentFile> {
    return this.#components;
  }

  renderHints(
    sources: InstanceSources
  ): RenderHintsJSON | undefined {
    return this.cyclic ? undefined : this.#find(sources)?.render;
  }

  expand(
    sources: InstanceSources
  ): InstanceExpansion | null {
    const source = this.cyclic ? null : this.#find(sources);
    if (source === null) {
      return null;
    }

    this.#source = source;
    const components = this.#scopedComponents();
    const actors = this.#scopedActors();
    this.#components = new Map(components.map((component) => [component.id, component]));
    this.#roots = actors
      .filter((file) => file.parentId === this.id)
      .map((file) => file.id);
    this.#expanded = new Map(actors.map((file) => [file.id, file]));

    return {
      components,
      actors
    };
  }

  reload(
    sources: InstanceSources
  ): InstanceRescope | null {
    const source = this.cyclic ? null : this.#find(sources);
    if (source === null || !source.sameShape(this.#source)) {
      return null;
    }

    this.#source = source;

    return this.rescope(this.#overrides);
  }

  retain(
    built: (id: string) => boolean
  ): void {
    for (const id of this.#expanded.keys()) {
      if (!built(id)) {
        this.#expanded.delete(id);
      }
    }
  }

  collapse(): InstanceCollapse {
    const collapsed = {
      actorIds: this.#roots,
      componentIds: [...this.#components.keys()]
    };
    this.#source = InstanceSource.EMPTY;
    this.#expanded = new Map();
    this.#components = new Map();
    this.#roots = [];

    return collapsed;
  }

  rescope(
    overrides: PrefabOverrides
  ): InstanceRescope {
    this.#overrides = overrides;

    return {
      actors: rescoped(this.#expanded, this.#scopedActors()),
      components: rescoped(this.#components, this.#scopedComponents())
    };
  }

  #find(
    sources: InstanceSources
  ): InstanceSource | null {
    const { origin } = this;
    if (origin.kind === "prefab") {
      const scene = sources.prefabs.find(origin.sceneId);

      return scene === null ? null : new InstanceSource([], scene.actors);
    }

    const { sceneId, templateId } = origin;
    const template = sceneId === null || sceneId === sources.sceneId ?
      sources.templates.find(templateId) :
      sources.prefabs.find(sceneId)?.templates?.find(({ id }) => id === templateId) ?? null;

    return template === null ?
      null :
      new InstanceSource(template.components, template.actors, template.render);
  }

  #scopedComponents(): SceneComponentFile[] {
    return this.#source.components.map(
      (component) => this.#overrides.scopeComponent(component, this.id)
    );
  }

  #scopedActors(): SceneActorFile[] {
    return this.#source.actors.map(
      (file) => this.#rehomed(this.#overrides.scope(file, this.id))
    );
  }

  #rehomed(
    file: SceneActorFile
  ): SceneActorFile {
    const { sceneId } = this.origin;
    const { template } = file;
    if (sceneId === null || template === undefined || template.scene !== undefined) {
      return file;
    }

    return {
      ...file,
      template: withScene(template, sceneId)
    };
  }
}

function instanceOrigin(
  file: Readonly<SceneActorFile>
): InstanceOrigin | null {
  if (file.prefab !== undefined) {
    return {
      kind: "prefab",
      sceneId: file.prefab.id
    };
  }

  return file.template === undefined ? null : {
    kind: "template",
    templateId: file.template.id,
    sceneId: file.template.scene?.id ?? null
  };
}

function rescoped<TFile extends { id: string; }>(
  current: Map<string, TFile>,
  files: readonly TFile[]
): FileRescope<TFile>[] {
  return files.flatMap((scoped) => {
    const previous = current.get(scoped.id);
    if (previous === undefined) {
      return [];
    }
    current.set(scoped.id, scoped);

    return [{
      previous,
      scoped
    }];
  });
}

function withScene(
  template: SceneTemplateReference,
  sceneId: string
): SceneTemplateReference {
  return {
    ...template,
    scene: {
      id: sceneId,
      kind: kSceneKind
    }
  };
}

function componentShape(
  component: Readonly<SceneComponentFile>
): unknown {
  return [component.id, component.type, component.connections ?? null];
}
