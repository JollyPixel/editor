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

export interface OwnComponentRefOptions {
  /**
   * @default "self"
   */
  scope?: "self";
  actor?: undefined;
}

export interface SearchedComponentRefOptions {
  scope: ActorSearchScope;
  /**
   * Name, glob or path of the actors to look at.
   * @default every actor in the scope
   */
  actor?: string;
}

export type ComponentRefOptions =
  | OwnComponentRefOptions
  | SearchedComponentRefOptions;

export class LiveRef<T> {
  #actors: ActorRegistry<any>;
  #find: () => T | null;
  #current: T | null = null;
  #revision = -1;

  constructor(
    actors: ActorRegistry<any>,
    find: () => T | null
  ) {
    this.#actors = actors;
    this.#find = find;
  }

  get current(): T | null {
    const { revision } = this.#actors;
    if (this.#revision !== revision) {
      this.#current = this.#find();
      this.#revision = revision;
    }

    return this.#current;
  }
}

export type ComponentRef<
  T extends ActorComponent<any> = ActorComponent<any>
> = LiveRef<T>;

export type ActorRef<TContext = any> = LiveRef<Actor<TContext>>;
