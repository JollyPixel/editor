// Import Internal Dependencies
import type { Actor } from "../actor/Actor.ts";
import type { ActorComponent } from "../actor/ActorComponent.ts";

export type ComponentClass<
  T extends ActorComponent<any> = ActorComponent<any>
> = abstract new (
  ...args: any[]
) => T;

export type ComponentConstructor = new (actor: Actor<any>, ...args: any[]) => ActorComponent<any>;

type RequiresOptions<T extends ComponentConstructor> =
  T extends new (actor: Actor<any>, options: infer O, ...args: any[]) => any
    ? undefined extends O ? false : true
    : false;

export type ComponentOptionsArgs<T extends ComponentConstructor> =
  RequiresOptions<T> extends true
    ? [options: ConstructorParameters<T>[1]]
    : [options?: ConstructorParameters<T>[1]];
