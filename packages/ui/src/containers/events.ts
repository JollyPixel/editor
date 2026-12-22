export interface JollyResizeDetail {
  width: number;
  height: number;
  collapsed: boolean;
}

export interface JollyMoveDetail {
  x: number;
  y: number;
}

export interface JollyReorderDetail {
  keys: string[];
}

export interface JollyToggleDetail {
  open: boolean;
}

export interface JollyTabChangeDetail {
  value: string;
}

export interface JollyTabContextRequestDetail {
  value: string;
  x: number;
  y: number;
}

export interface JollyTabReorderDetail {
  value: string;
  /**
   * Index the tab asks to occupy once moved.
   */
  index: number;
}

export interface JollyTabDetachDetail {
  value: string;
  /**
   * Where the pointer was released, in screen pixels.
   */
  screenX: number;
  screenY: number;
}

export interface JollyHeadingChangeDetail {
  heading: string;
}

export interface JollySearchDetail {
  query: string;
}

export interface JollyContextActionDetail {
  id: string;
}

export interface PaneMoveDetail {
  pane: PaneElement;
  command: PaneMoveCommand;
}

export interface PaneVisibilityDetail {
  pane: string;
  visible: boolean;
}

export interface PaneFoldersDetail {
  pane: PaneElement;
}

export interface ContainerEventMap {
  "jolly-cancel": undefined;
  "jolly-close": { returnValue: string; };
  "jolly-context-action": JollyContextActionDetail;
  "jolly-exited": undefined;
  "jolly-folder-drag": { folder: Folder; event: PointerEvent; };
  "jolly-folder-reorder": {
    folder: Folder;
    command: "cancel" | "down" | "finish" | "start" | "up";
  };
  "jolly-heading-change": JollyHeadingChangeDetail;
  "jolly-layout-change": { snapshot: LayoutSnapshot; };
  "jolly-layout-dirty": LayoutChange;
  "jolly-move": JollyMoveDetail;
  "jolly-move-end": JollyMoveDetail;
  "jolly-pane-drag": PaneDragDetail;
  "jolly-pane-folders": PaneFoldersDetail;
  "jolly-pane-move": PaneMoveDetail;
  "jolly-pane-visibility": PaneVisibilityDetail;
  "jolly-reorder": JollyReorderDetail;
  "jolly-resize": JollyResizeDetail;
  "jolly-resize-end": JollyResizeDetail;
  "jolly-search": JollySearchDetail;
  "jolly-tab-action": JollyTabChangeDetail;
  "jolly-tab-change": JollyTabChangeDetail;
  "jolly-tab-close": JollyTabChangeDetail;
  "jolly-tab-context-request": JollyTabContextRequestDetail;
  "jolly-tab-detach": JollyTabDetachDetail;
  "jolly-tab-edit": JollyTabChangeDetail;
  "jolly-tab-reorder": JollyTabReorderDetail;
  "jolly-toggle": JollyToggleDetail;
}

export function emitContainerEvent<KName extends keyof ContainerEventMap>(
  target: EventTarget,
  name: KName,
  detail: ContainerEventMap[KName]
): void {
  emitComposedEvent(target, name, detail);
}

declare global {
  interface HTMLElementEventMap {
    "jolly-cancel": CustomEvent<undefined>;
    "jolly-close": CustomEvent<{ returnValue: string; }>;
    "jolly-context-action": CustomEvent<JollyContextActionDetail>;
    "jolly-exited": CustomEvent<undefined>;
    "jolly-folder-drag": CustomEvent<ContainerEventMap["jolly-folder-drag"]>;
    "jolly-folder-reorder": CustomEvent<ContainerEventMap["jolly-folder-reorder"]>;
    "jolly-heading-change": CustomEvent<JollyHeadingChangeDetail>;
    "jolly-layout-change": CustomEvent<ContainerEventMap["jolly-layout-change"]>;
    "jolly-layout-dirty": CustomEvent<LayoutChange>;
    "jolly-move": CustomEvent<JollyMoveDetail>;
    "jolly-move-end": CustomEvent<JollyMoveDetail>;
    "jolly-pane-drag": CustomEvent<PaneDragDetail>;
    "jolly-pane-folders": CustomEvent<PaneFoldersDetail>;
    "jolly-pane-move": CustomEvent<PaneMoveDetail>;
    "jolly-pane-visibility": CustomEvent<PaneVisibilityDetail>;
    "jolly-reorder": CustomEvent<JollyReorderDetail>;
    "jolly-resize": CustomEvent<JollyResizeDetail>;
    "jolly-resize-end": CustomEvent<JollyResizeDetail>;
    "jolly-search": CustomEvent<JollySearchDetail>;
    "jolly-tab-action": CustomEvent<JollyTabChangeDetail>;
    "jolly-tab-change": CustomEvent<JollyTabChangeDetail>;
    "jolly-tab-close": CustomEvent<JollyTabChangeDetail>;
    "jolly-tab-context-request": CustomEvent<JollyTabContextRequestDetail>;
    "jolly-tab-detach": CustomEvent<JollyTabDetachDetail>;
    "jolly-tab-edit": CustomEvent<JollyTabChangeDetail>;
    "jolly-tab-reorder": CustomEvent<JollyTabReorderDetail>;
    "jolly-toggle": CustomEvent<JollyToggleDetail>;
  }
}
// Import Internal Dependencies
import { emitComposedEvent } from "../core/events.ts";
import type { Folder } from "./folder/Folder.ts";
import type {
  LayoutChange,
  LayoutSnapshot
} from "./dock/layout.ts";
import type {
  PaneDragDetail,
  PaneElement,
  PaneMoveCommand
} from "./pane/Pane.ts";
