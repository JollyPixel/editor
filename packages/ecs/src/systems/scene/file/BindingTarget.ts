// Import Internal Dependencies
import type { SceneBindingFile } from "./SceneFile.ts";

export interface BindingSpace<TActor, TComponent> {
  actor(
    id: string
  ): TActor;
  component(
    id: string
  ): TComponent;
}

export type BindingScope = BindingSpace<string, string>;

export type BindingResolver = (
  target: BindingTarget
) => BindingTarget | null;

export class BindingTarget {
  static from(
    binding: Readonly<SceneBindingFile>
  ): BindingTarget {
    return "actor" in binding ?
      new BindingTarget("actor", binding.actor) :
      new BindingTarget(
        "component",
        binding.component,
        "output" in binding ? binding.output : null
      );
  }

  readonly kind: "actor" | "component";
  readonly id: string;
  readonly output: string | null;

  constructor(
    kind: "actor" | "component",
    id: string,
    output: string | null = null
  ) {
    this.kind = kind;
    this.id = id;
    this.output = output;
  }

  findIn<TActor, TComponent>(
    space: BindingSpace<TActor, TComponent>
  ): TActor | TComponent {
    return this.kind === "actor" ?
      space.actor(this.id) :
      space.component(this.id);
  }

  withId(
    id: string
  ): BindingTarget {
    return new BindingTarget(this.kind, id, this.output);
  }

  within(
    scope: BindingScope
  ): BindingTarget {
    return this.withId(this.findIn(scope));
  }

  toFile(): SceneBindingFile {
    if (this.kind === "actor") {
      return { actor: this.id };
    }

    return this.output === null ?
      { component: this.id } :
      {
        component: this.id,
        output: this.output
      };
  }
}
