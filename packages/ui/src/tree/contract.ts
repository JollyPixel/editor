// Import Internal Dependencies
import { emitComposedEvent } from "../core/events.ts";
import type { AnchorRect } from "../core/geometry/anchoredPosition.ts";
import type { IconName } from "../icon/registry.ts";
import type { PeerAvatar } from "../peer/avatar/Avatar.ts";

export type TreeDropWhere =
  | "above"
  | "inside"
  | "below";

export interface TreeBadge {
  color: string;
  title?: string;
  /**
   * Drawn in `color` in place of the dot.
   */
  icon?: IconName;
}

export type TreeSwatchPosition = "start" | "end";

export type TreeToggleStyle = "chevron" | "box";

export type TreeReserveToggle = "level" | "tree";

export type TreeIndentGuidesScope = "all" | "selected";

export type TreeLock = boolean | "inherited";

export interface TreeSwatch {
  title: string;
  /**
   * Any CSS colour; empty when omitted.
   */
  color?: string;
  ring?: string;
}

export interface TreeNode<
  TData = unknown
> {
  id: string;
  label: string;
  children?: TreeNode<TData>[];
  /**
   * `false` keeps the children shown, with no expand toggle.
   */
  collapsible?: boolean;
  icon?: IconName;
  iconColor?: string;
  /**
   * Drawn in place of `icon`, for a row that stands for a person.
   */
  avatar?: PeerAvatar;
  visible?: boolean;
  locked?: TreeLock;
  renamable?: boolean;
  detail?: string;
  badges?: TreeBadge[];
  swatch?: TreeSwatch;
  /**
   * Flags the row as a problem; the text is its tooltip.
   */
  warning?: string;
  /**
   * Marks a row still being created or processed; the text labels the
   * spinner drawn in place of `icon`.
   */
  pending?: string;
  data?: TData;
}

export interface JollySelectDetail {
  selected: string[];
  id: string | null;
}

export interface JollyActivateDetail {
  id: string;
  shiftKey: boolean;
}

export interface JollyActivateSwatchDetail {
  id: string;
}

export interface JollyContextRequestDetail {
  /**
   * `null` for the tree itself.
   */
  id: string | null;
  x: number;
  y: number;
  /**
   * Viewport rectangle of the row; `null` for the tree itself.
   */
  row: AnchorRect | null;
}

export interface JollyToggleExpandDetail {
  id: string;
  expanded: boolean;
}

export interface JollyToggleVisibleDetail {
  id: string;
  visible: boolean;
}

export interface JollyToggleLockDetail {
  id: string;
  locked: boolean;
}

export interface JollyRenameDetail {
  id: string;
  name: string;
}

export interface JollyRenameEndDetail {
  id: string;
  /**
   * The committed name, even when unchanged, or `null` when the rename was
   * cancelled, left blank or refused.
   */
  name: string | null;
}

export type TreeRenameValidator = (
  detail: JollyRenameDetail
) => string | null;

export interface JollyReparentDetail {
  movedIds: string[];
  targetId: string;
  where: TreeDropWhere;
}

export type TreeDropAccept = (
  detail: JollyReparentDetail
) => boolean;

export interface TreeDragOutPoint {
  movedIds: readonly string[];
  clientX: number;
  clientY: number;
}

export interface TreeDragOut {
  over(drag: TreeDragOutPoint): boolean;
  drop(drag: TreeDragOutPoint): void;
  leave(): void;
}

export interface DataEventMap {
  "jolly-select": JollySelectDetail;
  "jolly-activate": JollyActivateDetail;
  "jolly-activate-swatch": JollyActivateSwatchDetail;
  "jolly-context-request": JollyContextRequestDetail;
  "jolly-toggle-expand": JollyToggleExpandDetail;
  "jolly-toggle-visible": JollyToggleVisibleDetail;
  "jolly-toggle-lock": JollyToggleLockDetail;
  "jolly-rename": JollyRenameDetail;
  "jolly-rename-end": JollyRenameEndDetail;
  "jolly-reparent": JollyReparentDetail;
}

export function emitDataEvent<KName extends keyof DataEventMap>(
  target: EventTarget,
  name: KName,
  detail: DataEventMap[KName]
): void {
  emitComposedEvent(target, name, detail);
}

declare global {
  interface HTMLElementEventMap {
    "jolly-select": CustomEvent<JollySelectDetail>;
    "jolly-activate": CustomEvent<JollyActivateDetail>;
    "jolly-activate-swatch": CustomEvent<JollyActivateSwatchDetail>;
    "jolly-context-request": CustomEvent<JollyContextRequestDetail>;
    "jolly-toggle-expand": CustomEvent<JollyToggleExpandDetail>;
    "jolly-toggle-visible": CustomEvent<JollyToggleVisibleDetail>;
    "jolly-toggle-lock": CustomEvent<JollyToggleLockDetail>;
    "jolly-rename": CustomEvent<JollyRenameDetail>;
    "jolly-rename-end": CustomEvent<JollyRenameEndDetail>;
    "jolly-reparent": CustomEvent<JollyReparentDetail>;
  }
}
