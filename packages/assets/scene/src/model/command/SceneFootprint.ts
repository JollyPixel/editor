// Import Internal Dependencies
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import type {
  SceneCommand,
  SceneEnvironmentView,
  SceneNodeView
} from "../types.ts";
import {
  sceneCommandBefore,
  sceneConflictRefs,
  sceneCreatedRefs,
  sceneGuardRefs,
  type SceneBefore
} from "./sceneCommands.ts";
import { SceneValueRef } from "./SceneValueRef.ts";

// CONSTANTS
const kUnknown: SceneBefore = {
  nodes: [],
  containers: []
};

export class SceneFootprint {
  static capture(
    tree: SceneTreeReader,
    command: SceneCommand
  ): SceneFootprint {
    return new SceneFootprint(command, sceneCommandBefore(tree, command));
  }

  static unknown(
    command: SceneCommand
  ): SceneFootprint {
    return new SceneFootprint(command, kUnknown);
  }

  readonly #command: SceneCommand;
  readonly #before: SceneBefore;

  constructor(
    command: SceneCommand,
    before: SceneBefore
  ) {
    this.#command = command;
    this.#before = before;
  }

  get nodes(): readonly SceneNodeView[] {
    return this.#before.nodes;
  }

  get environment(): SceneEnvironmentView | undefined {
    return this.#before.environment;
  }

  get before(): SceneBefore {
    return this.#before;
  }

  conflictRefs(): SceneValueRef[] {
    return sceneConflictRefs(this.#command, this.#before);
  }

  writtenRefs(
    tree: Pick<SceneTreeReader, "ancestorIds">
  ): SceneValueRef[] {
    const containers = this.#before.containers
      .flatMap((id) => (id === null ? [] : [id, ...tree.ancestorIds(id)]))
      .map((id) => SceneValueRef.subtree(id));

    return [
      ...this.conflictRefs(),
      ...sceneCreatedRefs(this.#command),
      ...containers
    ];
  }

  guardRefs(): SceneValueRef[] {
    return sceneGuardRefs(this.#command, this.#before);
  }
}
