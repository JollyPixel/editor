// Import Internal Dependencies
import type { ActorRegistry } from "../systems/scene/ActorRegistry.ts";
import type { Actor } from "./Actor.ts";
import type { ActorComponent } from "./ActorComponent.ts";

export type ActorSearchScope = "descendants" | "ancestors" | "scene";

export interface ActorRefOptions {
  /**
   * @default "scene"
   */
  scope?: ActorSearchScope;
}

export interface OwnComponentSearchOptions {
  /**
   * @default "self"
   */
  scope?: "self";
  actor?: undefined;
}

export interface ScopedComponentSearchOptions {
  scope: ActorSearchScope;
  /**
   * Name, glob or path of the actors to look at.
   * @default every actor in the scope
   */
  actor?: string;
}

export type ComponentSearchOptions =
  | OwnComponentSearchOptions
  | ScopedComponentSearchOptions;

export type RefTarget = Actor<any> | ActorComponent<any>;

export interface RefSource<T extends RefTarget> {
  find(): T | null;
  hasStarted(
    target: T
  ): boolean;
}

export class LiveRef<T extends RefTarget> {
  #actors: ActorRegistry<any>;
  #source: RefSource<T>;
  #current: T | null = null;
  #revision = -1;

  constructor(
    actors: ActorRegistry<any>,
    source: RefSource<T>
  ) {
    this.#actors = actors;
    this.#source = source;
  }

  get current(): T | null {
    const { revision } = this.#actors;
    if (this.#revision !== revision) {
      this.#current = this.#source.find();
      this.#revision = revision;
    }

    return this.#current;
  }

  get started(): T | null {
    const { current } = this;

    return current !== null && this.#source.hasStarted(current) ? current : null;
  }
}

export type ComponentRef<
  T extends ActorComponent<any> = ActorComponent<any>
> = LiveRef<T>;

export type ActorRef<TContext = any> = LiveRef<Actor<TContext>>;
