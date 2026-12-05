// Import Internal Dependencies
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import { isSceneTemplate } from "../tree/sceneNodes.ts";
import type {
  SceneCommand,
  SceneEnvironmentView,
  SceneNodeView
} from "../types.ts";
import { SceneBefore } from "./SceneBefore.ts";
import type { SceneCommandSpec } from "./SceneCommandSpec.ts";
import { sceneCommandSpec } from "./sceneCommands.ts";
import { SceneValueRef } from "./SceneValueRef.ts";

export class SceneFootprint {
  static capture(
    tree: SceneTreeReader,
    command: SceneCommand
  ): SceneFootprint {
    return new SceneFootprint(command, sceneCommandSpec(command).before(tree, command));
  }

  static unknown(
    command: SceneCommand
  ): SceneFootprint {
    return new SceneFootprint(command, SceneBefore.NOTHING);
  }

  readonly #command: SceneCommand;
  readonly #spec: SceneCommandSpec<SceneCommand>;
  readonly #before: SceneBefore;

  constructor(
    command: SceneCommand,
    before: SceneBefore
  ) {
    this.#command = command;
    this.#spec = sceneCommandSpec(command);
    this.#before = before;
  }

  get nodes(): readonly SceneNodeView[] {
    return this.#before.nodes;
  }

  get environment(): SceneEnvironmentView | undefined {
    return this.#before.environment;
  }

  label(): string {
    return this.#spec.label(this.#command, this.#before);
  }

  conflictRefs(): SceneValueRef[] {
    return this.#spec.conflicts?.(this.#command, this.#before) ??
      this.#spec.writes(this.#command) ??
      [];
  }

  writtenRefs(
    tree: Pick<SceneTreeReader, "ancestorIds">
  ): SceneValueRef[] {
    const containers = this.#before.containers
      .flatMap((id) => (id === null ? [] : [id, ...tree.ancestorIds(id)]))
      .map((id) => SceneValueRef.subtree(id));

    return [
      ...this.conflictRefs(),
      ...this.#spec.created?.(this.#command) ?? [],
      ...containers
    ];
  }

  guardRefs(): SceneValueRef[] {
    return this.#spec.guards?.(this.#command, this.#before) ?? this.conflictRefs();
  }

  templateIds(
    tree: SceneTreeReader
  ): Set<string> {
    const templateIds = new Set<string>();
    for (const node of this.#before.nodes) {
      if (isSceneTemplate(node)) {
        templateIds.add(node.id);
      }
    }

    const touchedIds = [
      this.#spec.target(tree, this.#command)?.nodeId ?? null,
      ...this.#before.containers,
      ...this.#before.nodes.map((node) => node.id)
    ];
    for (const id of touchedIds) {
      const templateId = tree.findTemplateId(id);
      if (templateId !== null) {
        templateIds.add(templateId);
      }
    }

    return templateIds;
  }
}
