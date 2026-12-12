// Import Third-party Dependencies
import type { Lantern } from "@jolly-pixel/lantern";

// Import Internal Dependencies
import type { EditorAccess } from "../session/EditorAccess.ts";
import type { ConnectionStatus } from "../connection/ConnectionStatus.ts";
import type { EditorArchives } from "../session/EditorArchives.ts";
import type { EditorTags } from "../session/EditorTags.ts";
import type { EditorTargets } from "../session/EditorTargets.ts";
import type { ShellChannel } from "../shell/ShellChannel.ts";
import type { ProfilerDock } from "../runtime/ProfilerDock.ts";

export type EditorToolbarArchives = Pick<
  EditorArchives,
  | "canImport"
  | "canReset"
  | "dependencies"
  | "download"
  | "downloadAsset"
  | "pickAndImport"
  | "reset"
>;

export type EditorToolbarShell = Pick<ShellChannel, "framed" | "toggleWindow">;

export type EditorToolbarProfiler = Pick<
  ProfilerDock,
  "state" | "blockedBy" | "recording" | "toggle" | "on" | "off"
>;

export interface EditorToolbarSourcesOptions {
  targets: EditorTargets | null;
  tags: EditorTags | null;
  archives: EditorToolbarArchives;
  /**
   * @default null
   */
  connectionStatus?: ConnectionStatus | null;
  /**
   * @default null
   */
  access?: EditorAccess | null;
  lantern: Lantern;
  /**
   * @default null
   */
  shell?: EditorToolbarShell | null;
  /**
   * @default null
   */
  profiler?: EditorToolbarProfiler | null;
}

export class EditorToolbarSources {
  readonly targets: EditorTargets | null;
  readonly tags: EditorTags | null;
  readonly archives: EditorToolbarArchives;
  readonly connectionStatus: ConnectionStatus | null;
  readonly access: EditorAccess | null;
  readonly lantern: Lantern;
  readonly shell: EditorToolbarShell | null;
  readonly profiler: EditorToolbarProfiler | null;

  constructor(
    options: EditorToolbarSourcesOptions
  ) {
    this.targets = options.targets;
    this.tags = options.tags;
    this.archives = options.archives;
    this.connectionStatus = options.connectionStatus ?? null;
    this.access = options.access ?? null;
    this.lantern = options.lantern;
    this.shell = options.shell ?? null;
    this.profiler = options.profiler ?? null;
  }

  dispose(): void {
    this.targets?.dispose();
    this.tags?.dispose();
  }
}
