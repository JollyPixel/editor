// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import {
  FrameConsoles,
  forwardWindowShortcut,
  type FrameConsolesOptions,
  type LaunchIdentity,
  type ProfileCaptureRequest,
  type ShellCommand
} from "@jolly-pixel/editor.host";
import {
  InvalidPreferencesError,
  type PreferenceOverrides,
  type Preferences
} from "@jolly-pixel/preferences";
import type {
  PreferenceScopes,
  StudioSnapshot,
  StudioSnapshotView
} from "@jolly-pixel/server";
import type { Notifier } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { AssetKindSet } from "../catalog/AssetKindSet.ts";
import { AssetPath } from "../catalog/AssetPath.ts";
import type { StudioCatalog } from "../catalog/StudioCatalog.ts";
import type { EditorRegistry } from "../editors/EditorRegistry.ts";
import { BrowserState } from "../browser/BrowserState.ts";
import {
  EditorFrames,
  type EditorFramesOptions,
  type ScreenPoint
} from "../tabs/EditorFrames.ts";
import {
  EditorTabs,
  type EditorTab,
  type EditorTabOpenOptions,
  type EditorTabsOptions,
  type EditorTabTitle,
  type WindowMove,
  type ShellPage,
  type TabItem,
  type TabStrip
} from "../tabs/EditorTabs.ts";
import { SavedTabs } from "../tabs/SavedTabs.ts";
import { REMOTE_STATE_CHANGE } from "../api/RemoteState.ts";
import type {
  SharedSections,
  StudioProjectSettings
} from "../project/StudioProjectSettings.ts";
import { PreviewFrame } from "../preview/PreviewFrame.ts";
import { AssetSnapshots } from "../golem/AssetSnapshots.ts";
import {
  PLAY_LAUNCH,
  StudioPlay,
  type StudioPlayOptions
} from "../play/StudioPlay.ts";
import {
  PLAY_LOG_CHANGE,
  PlayLog
} from "../play/PlayLog.ts";
import { STUDIO_GENERAL_PREFERENCES } from "../../shared/preferences.ts";
import {
  DEBUG_TAB_ID,
  SETTINGS_TAB_ID
} from "./studioPages.ts";
import type { AssetOpenPlace } from "./assets/assetOpen.ts";

// CONSTANTS
const kShownInWindow = new Set<WindowMove>(["moved", "focused"]);

export interface AssetOpenOptions extends EditorTabOpenOptions {
  /**
   * Handed to the asset's editor, which shows what it names.
   */
  reveal?: string;
  /**
   * Handed to the asset's editor, which goes to that person's view.
   */
  joinPeer?: string;
  /**
   * Opens the asset on this tagged version, read-only.
   */
  tag?: string;
  /**
   * A window opens without counting toward the tab cap; a blocked pop-up is
   * reported and opens nothing.
   * @default "tab"
   */
  place?: AssetOpenPlace;
}

export interface StudioSessionRenewal {
  renew(): Promise<void>;
  onRenewed(
    listener: () => void
  ): () => void;
}

export interface StudioSessionUser {
  readonly identity: LaunchIdentity | null;
  /**
   * Where the frames connect.
   */
  readonly socket: URL;
  /**
   * What frames read with their launch and change with `update-preferences`.
   */
  readonly preferences: Preferences;
  readonly renewal: StudioSessionRenewal | null;
  /**
   * Marks the Settings tab unsaved while its drafts differ from the project.
   */
  readonly project: StudioProjectSettings | null;
  /**
   * Sent to each frame with its launch, then on every change.
   */
  readonly sharedSections: SharedSections;
}

export interface StudioSessionConsole {
  toggle(): void;
  /**
   * Mirrors the active frame's console namespaces when given.
   */
  readonly commands?: FrameConsolesOptions["commands"];
}

export type StudioSessionPlay = Pick<
  StudioPlayOptions,
  "project" | "offline"
>;

export interface StudioSessionSlots {
  strip: TabStrip;
  frames: HTMLElement;
  home: HTMLElement;
  homeTab: TabItem;
  pages: readonly ShellPage[];
}

export interface StudioSessionOptions extends Pick<
  EditorTabsOptions,
  "cap" | "confirmEvict" | "confirmClose"
> {
  catalog: StudioCatalog;
  share: EditorFramesOptions["share"];
  notifications: EditorFramesOptions["notifications"];
  user: StudioSessionUser;
  scopes: PreferenceScopes;
  editors: EditorRegistry;
  slots: StudioSessionSlots;
  console?: StudioSessionConsole;
  onTabsChange?: () => void;
  onInEyeRequest?: (personId: string) => void;
  onViewSyncChange?: () => void;
  play?: StudioSessionPlay;
  /**
   * @default new BrowserState()
   */
  browserState?: BrowserState;
  /**
   * @default location.origin
   */
  launchOrigin?: string;
  /**
   * Whether `restoreTabs` reopens in a window the tabs that were in one.
   * @default false
   */
  restoresWindows?: boolean;
}

export class StudioSession {
  readonly kinds: AssetKindSet;
  readonly tabs: EditorTabs;
  readonly previews: PreviewFrame;
  readonly play: StudioPlay | null;

  #catalog: StudioCatalog;
  #frames: EditorFrames;
  #snapshots: AssetSnapshots;
  #notifications: Notifier;
  #restoresWindows: boolean;
  #editors: EditorRegistry;
  #browserState: BrowserState;
  #onTabsChange: (() => void) | undefined;
  #onInEyeRequest: ((personId: string) => void) | undefined;
  #onViewSyncChange: (() => void) | undefined;
  #console: StudioSessionConsole | undefined;
  #user: StudioSessionUser;
  #scopes: PreferenceScopes;
  #stopRenewal: (() => void) | undefined;
  #restoring = false;
  #playedFrom: string | null = null;
  #listening = new AbortController();

  constructor(
    options: StudioSessionOptions
  ) {
    const { slots, user } = options;
    this.#catalog = options.catalog;
    this.#editors = options.editors;
    this.#notifications = options.notifications;
    this.#restoresWindows = options.restoresWindows ?? false;
    this.#browserState = options.browserState ?? new BrowserState();
    this.#onTabsChange = options.onTabsChange;
    this.#onInEyeRequest = options.onInEyeRequest;
    this.#onViewSyncChange = options.onViewSyncChange;
    this.#console = options.console;
    this.#user = user;
    this.#scopes = options.scopes;
    this.kinds = options.editors.kindSet();
    const commands = options.console?.commands;
    this.#frames = new EditorFrames({
      container: slots.frames,
      launchOrigin: options.launchOrigin,
      share: options.share,
      identity: () => user.identity,
      socket: user.socket,
      consoles: commands === undefined ?
        undefined :
        new FrameConsoles({ commands }),
      preferences: user.preferences,
      sharedSections: user.sharedSections,
      scopes: options.scopes,
      notifications: options.notifications,
      onShellCommand: this.#onShellCommand
    });
    this.tabs = new EditorTabs({
      strip: slots.strip,
      home: slots.home,
      homeTab: slots.homeTab,
      pages: slots.pages,
      cap: options.cap,
      confirmEvict: options.confirmEvict,
      confirmClose: options.confirmClose,
      frames: this.#frames,
      onChange: this.#onChange
    });
    this.play = options.play === undefined ?
      null :
      new StudioPlay({
        ...options.play,
        catalog: this.#catalog,
        activeAsset: () => (this.tabs.active === DEBUG_TAB_ID ? this.#playedFrom : this.tabs.active),
        stats: () => user.preferences.values(STUDIO_GENERAL_PREFERENCES).playStats,
        log: new PlayLog({
          clearsOnStart: () => user.preferences.values(STUDIO_GENERAL_PREFERENCES).clearDebugOnPlay
        })
      });
    if (this.play !== null) {
      this.#bindDebugTab(this.play);
    }
    this.#catalog.on("change", this.#syncTabs);
    this.previews = new PreviewFrame({
      url: options.editors.previewUrl(),
      share: options.share,
      identity: () => user.identity,
      socket: user.socket,
      launchOrigin: options.launchOrigin,
      onRefused: () => void user.renewal?.renew(),
      editorsIdle: () => this.tabs.untilIdle()
    });
    this.#snapshots = new AssetSnapshots({
      editors: this.#frames,
      previews: this.previews
    });
    this.#stopRenewal = user.renewal?.onRenewed(() => {
      this.#frames.notifySessionRenewed();
      this.previews.notifySessionRenewed();
    });
    window.addEventListener("beforeunload", this.#onBeforeUnload, {
      signal: this.#listening.signal
    });
    this.#listening.signal.addEventListener(
      "abort",
      forwardWindowShortcut(this.#toggleActiveWindow),
      { once: true }
    );
    const { project } = user;
    project?.addEventListener(REMOTE_STATE_CHANGE, () => {
      this.tabs.markUnsaved(SETTINGS_TAB_ID, project.drafts.changed);
    }, {
      signal: this.#listening.signal
    });
  }

  toggleConsole(): void {
    this.#console?.toggle();
  }

  captureProfile(
    assetId: string,
    request: ProfileCaptureRequest
  ): Promise<unknown> {
    return this.#frames.captureProfile(assetId, request);
  }

  snapshot(
    assetId: string,
    views: readonly StudioSnapshotView[] | undefined,
    size: number
  ): Promise<StudioSnapshot> {
    return this.#snapshots.take(assetId, views, size);
  }

  async openAsset(
    assetId: string,
    options: AssetOpenOptions = {}
  ): Promise<boolean> {
    const { reveal, joinPeer, tag, place = "tab", ...tabOptions } = options;
    const tab = this.#editorTab(assetId);
    if (tab === null) {
      return false;
    }

    const opened = place === "window" ?
      kShownInWindow.has(this.#openInWindow(tab, null)) :
      await this.tabs.open(tab, tabOptions);
    if (opened && reveal !== undefined) {
      this.#frames.reveal(assetId, reveal);
    }
    if (opened && tag !== undefined) {
      this.#frames.view(assetId, tag);
    }
    if (opened && joinPeer !== undefined) {
      this.#frames.joinPeer(assetId, joinPeer);
    }

    return opened;
  }

  canOpen(
    assetId: string
  ): boolean {
    return this.#editorTab(assetId) !== null;
  }

  followPeer(
    assetId: string,
    personId: string | null
  ): void {
    this.#frames.followPeer(assetId, personId);
  }

  detach(
    id: string,
    at: ScreenPoint
  ): WindowMove {
    const tab = this.#editorTab(id);

    return tab === null ? "missing" : this.#openInWindow(tab, at);
  }

  toggleWindow(
    id: string
  ): WindowMove {
    const moved = this.tabs.toggleWindow(id);
    this.#reportWindowMove(moved);

    return moved;
  }

  async restoreTabs(): Promise<void> {
    const saved = this.#browserState.tabs;
    const windows = new Set(this.#restoresWindows ? saved.windows : []);

    this.#restoring = true;
    try {
      for (const id of saved.ids) {
        const tab = windows.has(id) ? this.#editorTab(id) : null;
        if (tab !== null && this.tabs.openInWindow(tab) === "moved") {
          continue;
        }
        if (this.tabs.docked >= this.tabs.cap) {
          continue;
        }

        await this.openAsset(
          id,
          { focus: false }
        );
      }
      for (const id of saved.pages) {
        this.tabs.openPage(id);
      }
    }
    finally {
      this.#restoring = false;
    }
    if (!this.tabs.focus(saved.active)) {
      this.#saveTabs();
    }
  }

  reloadEditor(
    name: string
  ): void {
    for (const assetId of this.tabs.ids()) {
      const record = this.#catalog.record(assetId);
      if (
        record !== undefined &&
        this.#editors.findEditor(record.kind)?.name === name
      ) {
        this.tabs.reload(assetId);
      }
    }
  }

  dispose(): void {
    this.#listening.abort();
    this.#catalog.off("change", this.#syncTabs);
    this.#stopRenewal?.();
    this.tabs.dispose();
    this.#frames.dispose();
    this.previews.dispose();
    this.play?.dispose();
  }

  #tabsChanged(): void {
    this.play?.changed();
    this.#onTabsChange?.();
  }

  #bindDebugTab(
    play: StudioPlay
  ): void {
    const { signal } = this.#listening;
    play.addEventListener(PLAY_LAUNCH, () => {
      if (this.tabs.active !== DEBUG_TAB_ID) {
        this.#playedFrom = this.tabs.active;
      }
      this.tabs.openPage(DEBUG_TAB_ID);
    }, { signal });
    play.log.addEventListener(PLAY_LOG_CHANGE, () => {
      this.tabs.markPageFailed(DEBUG_TAB_ID, play.log.failed);
    }, { signal });
  }

  #editorTab(
    assetId: string
  ): EditorTab | null {
    const record = this.#catalog.record(assetId);
    const editor = record === undefined ?
      undefined :
      this.#editors.findEditor(record.kind);
    if (record === undefined || editor === undefined) {
      return null;
    }

    return {
      id: assetId,
      editor: editor.name,
      ...this.#tabTitle(record),
      url: this.#editors.pageUrl(editor.name, assetId),
      icon: this.kinds.kindIcon(record.kind)
    };
  }

  #openInWindow(
    tab: EditorTab,
    at: ScreenPoint | null
  ): WindowMove {
    const moved = this.tabs.openInWindow(tab, at);
    this.#reportWindowMove(moved);

    return moved;
  }

  #reportWindowMove(
    moved: WindowMove
  ): void {
    if (moved === "blocked") {
      this.#notifications.notify({
        tone: "warning",
        title: "The editor window did not open.",
        message: "Allow pop-ups for this site, then try again."
      });
    }
    else if (moved === "unsaved") {
      this.#notifications.notify({
        tone: "info",
        title: "The editor is still saving.",
        message: "Try again once its tab no longer shows unsaved changes."
      });
    }
  }

  #tabTitle(
    record: AssetRecordData
  ): EditorTabTitle {
    const path = AssetPath.parse(record.path);

    return {
      label: this.kinds.trimExtension(record.kind, path.name),
      tooltip: path.toString()
    };
  }

  readonly #onShellCommand = (
    command: ShellCommand,
    from: string
  ): void => {
    switch (command.type) {
      case "jolly-open-asset":
        void this.openAsset(
          command.target,
          command.reveal === undefined ? {} : { reveal: command.reveal }
        );
        break;
      case "jolly-toggle-console":
        this.toggleConsole();
        break;
      case "jolly-toggle-window":
        this.toggleWindow(from);
        break;
      case "jolly-play":
        this.play?.play(command.scope);
        break;
      case "jolly-session-refused":
        void this.#user.renewal?.renew();
        break;
      case "jolly-unsaved":
        this.tabs.markUnsaved(from, command.unsaved);
        break;
      case "jolly-editor-state":
        this.tabs.markState(from, command.state);
        this.#onViewSyncChange?.();
        break;
      case "jolly-view-mirrored":
        this.tabs.markMirrored(from, command.mirrored);
        this.#onViewSyncChange?.();
        break;
      case "jolly-in-eye":
        this.#onInEyeRequest?.(command.personId);
        break;
      case "jolly-update-preferences":
        this.#updatePreferences(command.scope, command.patch);
        break;
      default: {
        const unhandled: never = command;
        throw new Error(
          `Unhandled shell command: ${JSON.stringify(unhandled)}`
        );
      }
    }
  };

  #updatePreferences(
    name: string,
    patch: PreferenceOverrides
  ): void {
    const scope = this.#scopes.find(name);
    if (scope === undefined) {
      return;
    }

    try {
      this.#user.preferences.update(scope, patch);
    }
    catch (error) {
      if (!(error instanceof InvalidPreferencesError)) {
        throw error;
      }
      this.#frames.sharePreferences(scope.name);
    }
  }

  readonly #toggleActiveWindow = (): void => {
    if (this.tabs.has(this.tabs.active)) {
      this.toggleWindow(this.tabs.active);
    }
  };

  readonly #onBeforeUnload = (
    event: BeforeUnloadEvent
  ): void => {
    if (this.tabs.unsaved) {
      event.preventDefault();
    }
  };

  readonly #onChange = (): void => {
    this.#saveTabs();
    this.#tabsChanged();
  };

  readonly #saveTabs = (): void => {
    if (this.#restoring) {
      return;
    }

    this.#browserState.tabs = new SavedTabs(
      this.tabs.ids(),
      this.tabs.active,
      this.tabs.restorablePages(),
      this.tabs.windowIds()
    );
  };

  readonly #syncTabs = (): void => {
    for (const assetId of this.tabs.ids()) {
      const record = this.#catalog.record(assetId);
      if (record === undefined) {
        this.tabs.close(assetId);
      }
      else {
        this.tabs.relabel(
          assetId,
          this.#tabTitle(record)
        );
      }
    }
    this.#tabsChanged();
  };
}
