// Import Internal Dependencies
import type {
  BindingScope,
  BindingTarget
} from "./BindingTarget.ts";
import { InstancePath } from "./InstancePath.ts";
import type { SceneActorFile } from "./SceneFile.ts";

export class InstanceScope implements BindingScope {
  static from(
    instance: Readonly<Pick<SceneActorFile, "id" | "template">>
  ): InstanceScope {
    return new InstanceScope(instance.id, instance.template?.id ?? null);
  }

  readonly instanceId: string;
  readonly rootId: string | null;

  constructor(
    instanceId: string,
    rootId: string | null = null
  ) {
    this.instanceId = instanceId;
    this.rootId = rootId;
  }

  actor(
    id: string
  ): string {
    return id === this.rootId ?
      this.instanceId :
      InstancePath.join(this.instanceId, id);
  }

  component(
    id: string
  ): string {
    return InstancePath.join(this.instanceId, id);
  }

  toSource(
    target: BindingTarget
  ): BindingTarget | null {
    if (target.kind === "actor" && target.id === this.instanceId) {
      return this.rootId === null ? null : target.withId(this.rootId);
    }

    const inner = InstancePath.parse(target.id);

    return inner?.instanceId === this.instanceId ?
      target.withId(inner.path) :
      null;
  }
}
