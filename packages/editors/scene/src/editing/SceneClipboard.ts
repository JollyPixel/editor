// Import Third-party Dependencies
import {
  CopiedComponent,
  CopiedNodes,
  type SceneDocument
} from "@jolly-pixel/asset.scene/client";
import { decodeSceneTransfer } from "@jolly-pixel/asset.scene/contract";
import { InstancePath } from "@jolly-pixel/ecs";
import type { LogQueue } from "@jolly-pixel/ui";
import { formatCount } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { SceneAccess } from "../access/SceneAccess.ts";
import {
  SCENE_HISTORY_SCOPE,
  type SceneHistory
} from "../features/history/sceneHistory.ts";
import {
  localTransform,
  rebaseTransform
} from "../scene/sceneTransform.ts";
import type {
  ComponentFocus,
  SelectionStore
} from "../state/SelectionStore.ts";
import type { TemplateIsolation } from "../state/TemplateIsolation.ts";
import type {
  SceneAssetSlots,
  SceneLiveView
} from "./SceneEditing.ts";

// CONSTANTS
const kHistoryLabel = "Paste";
const kBlockedMessage = "The browser blocked the clipboard. Use the keyboard to copy and paste.";
const kNothingMessage = "The clipboard holds no actor or component.";
const kForbiddenMessage = "You do not have the permission to paste this here.";
const kNoOwnerMessage = "Select an actor to paste the component on.";
const kRefusedMessage = "Nothing was pasted: this scene already uses parts of the copied template.";

interface PasteSlot {
  parentId: string | null;
  beforeId?: string;
}

export interface PastePoint {
  readonly besideIds: readonly string[];
  readonly ownerIds: readonly string[];
  readonly focused: ComponentFocus | null;
}

export interface SceneClipboardOptions {
  sceneId: string;
  document: SceneDocument;
  history: Pick<SceneHistory, "record">;
  selection: Pick<SelectionStore, "ids" | "focused" | "select" | "focus">;
  isolation: Pick<TemplateIsolation, "templateId">;
  live: Pick<SceneLiveView, "findAnchor">;
  assetSlots: Pick<SceneAssetSlots, "canInclude">;
  access: Pick<SceneAccess, "can">;
  log: Pick<LogQueue, "push">;
  system: Pick<Clipboard, "readText" | "writeText"> | undefined;
}

export class SceneClipboard {
  #sceneId: string;
  #document: SceneDocument;
  #history: Pick<SceneHistory, "record">;
  #selection: SceneClipboardOptions["selection"];
  #isolation: Pick<TemplateIsolation, "templateId">;
  #live: Pick<SceneLiveView, "findAnchor">;
  #assetSlots: Pick<SceneAssetSlots, "canInclude">;
  #access: Pick<SceneAccess, "can">;
  #log: Pick<LogQueue, "push">;
  #system: SceneClipboardOptions["system"];

  constructor(
    options: SceneClipboardOptions
  ) {
    this.#sceneId = options.sceneId;
    this.#document = options.document;
    this.#history = options.history;
    this.#selection = options.selection;
    this.#isolation = options.isolation;
    this.#live = options.live;
    this.#assetSlots = options.assetSlots;
    this.#access = options.access;
    this.#log = options.log;
    this.#system = options.system;
  }

  get canCopy(): boolean {
    const { tree } = this.#document;
    const { focused, ids } = this.#selection;

    return focused === null ?
      ids.some((id) => tree.has(id) && tree.template(id) === undefined) :
      tree.component(focused.componentId) !== undefined;
  }

  get canPaste(): boolean {
    return this.#access.can("hierarchy") || this.#access.can("components");
  }

  get atSelection(): PastePoint {
    const { ids, focused } = this.#selection;

    return {
      besideIds: ids,
      ownerIds: ids,
      focused
    };
  }

  get atRoot(): PastePoint {
    return {
      besideIds: [],
      ownerIds: this.#selection.ids,
      focused: null
    };
  }

  copy(): string | null {
    const { tree } = this.#document;
    const { focused, ids } = this.#selection;
    const copied = focused === null ?
      CopiedNodes.from(
        tree,
        ids,
        (id) => rebaseTransform(tree, this.#live, id, { parentId: null })
      ) :
      CopiedComponent.from(tree, focused.componentId);

    return copied === null ? null : JSON.stringify(copied);
  }

  paste(
    text: string,
    point: PastePoint = this.atSelection
  ): boolean {
    const copied = decodeSceneTransfer(text);
    if (copied === null) {
      return false;
    }

    if (copied instanceof CopiedNodes) {
      this.#pasteNodes(copied, point);
    }
    else {
      this.#pasteComponent(copied, point);
    }

    return true;
  }

  async copyToSystem(): Promise<void> {
    const text = this.copy();
    if (text === null) {
      return;
    }

    const written = await this.#system?.writeText(text).then(() => true, () => false);
    if (written !== true) {
      this.#log.push(kBlockedMessage);
    }
  }

  async pasteFromSystem(
    point: PastePoint = this.atSelection
  ): Promise<void> {
    const text = await this.#system?.readText().catch(() => undefined);
    if (text === undefined) {
      this.#log.push(kBlockedMessage);
    }
    else if (!this.paste(text, point)) {
      this.#log.push(kNothingMessage);
    }
  }

  #pasteNodes(
    copied: CopiedNodes,
    point: PastePoint
  ): void {
    if (!this.#access.can("hierarchy")) {
      this.#log.push(kForbiddenMessage);

      return;
    }

    const { tree } = this.#document;
    const { parentId, beforeId } = this.#slot(point.besideIds);
    const { templates, subtrees, lostLinks, skippedInstances } = copied.pasteInto({
      tree,
      sceneId: this.#sceneId,
      parentId,
      canInclude: (scene) => this.#assetSlots.canInclude(scene),
      toLocal: (world) => localTransform(tree, this.#live, world, { parentId })
    });
    if (!templates.every((nodes) => tree.canAdd(nodes))) {
      this.#log.push(kRefusedMessage);

      return;
    }

    const added = this.#history.record(SCENE_HISTORY_SCOPE, kHistoryLabel, () => {
      for (const template of templates) {
        this.#document.addSubtree(template);
      }

      return subtrees.flatMap(
        (nodes) => (this.#document.addSubtree(nodes, beforeId) ? [nodes[0].id] : [])
      );
    });
    if (added.length > 0) {
      this.#selection.select(added);
    }
    this.#reportLostLinks(lostLinks);
    if (skippedInstances > 0) {
      this.#log.push(
        `${formatCount(skippedInstances, "instance")} left out: the scene or template would hold itself.`
      );
    }
  }

  #pasteComponent(
    copied: CopiedComponent,
    { ownerIds, focused }: PastePoint
  ): void {
    const { tree } = this.#document;
    if (!this.#access.can("components")) {
      this.#log.push(kForbiddenMessage);

      return;
    }

    const owners = ownerIds
      .filter((id) => tree.canHoldComponents(id))
      .flatMap((id) => tree.actor(id) ?? []);
    if (owners.length === 0) {
      this.#log.push(kNoOwnerMessage);

      return;
    }

    const beforeId = focused === null ? undefined : tree.findNextComponent(focused.componentId);
    const pasted = owners.map((owner) => {
      return {
        ownerId: owner.id,
        ...copied.pasteOnto(tree, owner)
      };
    });
    const added = this.#history.record(
      SCENE_HISTORY_SCOPE,
      kHistoryLabel,
      () => pasted.flatMap(({ ownerId, component }) => {
        const componentId = this.#document.addComponent(ownerId, {
          ...component,
          beforeId
        });

        return componentId === null ? [] : [{
          ownerId,
          componentId
        }];
      })
    );
    if (added.length === 1) {
      this.#selection.focus(added[0]);
    }
    this.#reportLostLinks(pasted.reduce((total, { lostLinks }) => total + lostLinks, 0));
  }

  #slot(
    besideIds: readonly string[]
  ): PasteSlot {
    const { tree } = this.#document;
    const ids = besideIds.map((id) => InstancePath.parse(id)?.instanceId ?? id);
    const id = tree.topmostIds(ids).at(-1);
    if (id === undefined) {
      return { parentId: this.#isolation.templateId };
    }

    return tree.template(id) === undefined ?
      {
        parentId: tree.node(id)?.parentId ?? null,
        beforeId: tree.findNextSibling(id)
      } :
      { parentId: id };
  }

  #reportLostLinks(
    count: number
  ): void {
    if (count > 0) {
      this.#log.push(`${formatCount(count, "link")} dropped: this scene does not have the target.`);
    }
  }
}
