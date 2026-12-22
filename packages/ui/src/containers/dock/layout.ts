// CONSTANTS
export const LAYOUT_VERSION = 1;

export interface PaneGroupState {
  panes: string[];
  active: string;
}

export type DockColumn = "primary" | "secondary";

export interface DockState {
  size?: number;
  collapsed?: boolean;
  groups: PaneGroupState[];
  secondary?: PaneGroupState[];
}

export interface FloatingState {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface PaneState {
  collapsed?: boolean;
}

export interface FolderState {
  open: boolean;
}

export interface LayoutSnapshot {
  v: number;
  docks: Record<string, DockState>;
  floating: Record<string, FloatingState>;
  geometry: Record<string, FloatingState>;
  panes: Record<string, PaneState>;
  folders: Record<string, Record<string, FolderState>>;
}

export interface DeclaredGroup {
  panes: string[];
  active?: string;
}

export interface DeclaredDock {
  key: string;
  size?: number;
  groups: DeclaredGroup[];
  double?: boolean;
  secondary?: DeclaredGroup[];
}

export interface DeclaredFloating {
  key: string;
  geometry: FloatingState;
}

export interface DeclaredLayout {
  docks: DeclaredDock[];
  floating: DeclaredFloating[];
  locked: string[];
}

export interface DockChange {
  type: "dock";
  dock: string;
  size?: number;
  collapsed?: boolean;
}

export interface FloatingChange {
  type: "floating";
  pane: string;
  geometry: FloatingState;
}

export interface PaneChange {
  type: "pane";
  pane: string;
  collapsed: boolean;
}

export interface FolderChange {
  type: "folder";
  pane: string;
  folder: string;
  open: boolean;
}

export interface GroupChange {
  type: "group";
  pane: string;
}

export type LayoutChange =
  | DockChange
  | FloatingChange
  | FolderChange
  | GroupChange
  | PaneChange;

export interface PanePlacement {
  dock: string;
  column: DockColumn;
  index: number;
  count: number;
  group: string[];
  active: boolean;
}

export interface DockAddress {
  dock: string;
  column: DockColumn;
}
