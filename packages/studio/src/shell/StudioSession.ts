// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import {
  FrameConsoles,
  type FrameConsolesOptions,
  type LaunchIdentity,
  type ShellCommand
} from "@jolly-pixel/editor.host";
import {
  InvalidPreferencesError,
  type PreferenceOverrides,
  type Preferences
} from "@jolly-pixel/preferences";
import type { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import type { AssetKindSet } from "../catalog/AssetKindSet.ts";
import { AssetPath } from "../catalog/AssetPath.ts";
import type { StudioCatalog } from "../catalog/StudioCatalog.ts";
import type { EditorRegistry } from "../editors/EditorRegistry.ts";
import { BrowserState } from "../browser/BrowserState.ts";
import {
  EditorFrames,
  type EditorFramesOptions
} from "../tabs/EditorFrames.ts";
import {
  EditorTabs,
  type EditorTabOpenOptions,
  type EditorTabsOptions,
  type EditorTabTitle,
  type ShellPage,
  type TabItem,
  type TabStrip
} from "../tabs/EditorTabs.ts";
import { SavedTabs } from "../tabs/SavedTabs.ts";
import { REMOTE_STATE_CHANGE } from "../api/RemoteState.ts";
import type { StudioProjectSettings } from "../project/StudioProjectSettings.ts";
import { PreviewFrame } from "../preview/PreviewFrame.ts";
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

export interface AssetOpenOptions extends EditorTabOpenOptions {
  /**
   * Handed to the asset's editor, which shows what it names.
   */
  reveal?: string;
  /**
   * Opens the asset on this tagged version, read-only.
   */
  tag?: string;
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
   * What frames read with their launch and change with `update-preferences`.
   */
  readonly preferences: Preferences;
  readonly renewal: StudioSessionRenewal | null;
  /**
   * Marks the Settings tab unsaved while its drafts differ from the project.
   */
  readonly project: StudioProjectSettings | null;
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
  "project" | "query"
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
  play?: StudioSessionPlay;
  /**
   * @default new BrowserState()
   */
  browserState?: BrowserState;
  /**
   * @default location.origin
   */
  launchOrigin?: string;
}

export class StudioSession {
  readonly kinds: AssetKindSet;
  readonly tabs: EditorTabs;
  readonly previews: PreviewFrame;
  readonly play: StudioPlay | null;

  #catalog: StudioCatalog;
  #frames: EditorFrames;
  #editors: EditorRegistry;
  #browserState: BrowserState;
  #onTabsChange: (() => void) | undefined;
  #console: StudioSessionConsole | undefined;
  #user: StudioSessionUser;
  #scopes: PreferenceScopes;
  #stopRenewal: (() => void) | undefined;
  #restoring = false;
  #listening = new AbortController();

  constructor(
    options: StudioSessionOptions
  ) {
    const { slots, user } = options;
    this.#catalog = options.catalog;
    this.#editors = options.editors;
    this.#browserState = options.browserState ?? new BrowserState();
    this.#onTabsChange = options.onTabsChange;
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
      consoles: commands === undefined ?
        undefined :
        new FrameConsoles({ commands }),
      preferences: user.preferences,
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
        activeAsset: () => this.tabs.active,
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
      launchOrigin: options.launchOrigin,
      onRefused: () => void user.renewal?.renew(),
      editorsIdle: () => this.tabs.untilIdle()
    });
    this.#stopRenewal = user.renewal?.onRenewed(() => {
      this.#frames.notifySessionRenewed();
      this.previews.notifySessionRenewed();
    });
    window.addEventListener("beforeunload", this.#onBeforeUnload, {
      signal: this.#listening.signal
    });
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

  async openAsset(
    assetId: string,
    options: AssetOpenOptions = {}
  ): Promise<boolean> {
    const { reveal, tag, ...tabOptions } = options;
    const record = this.#catalog.record(assetId);
    if (record === undefined) {
      return false;
    }

    const editor = this.#editors.findEditor(record.kind);
    if (editor === undefined) {
      return false;
    }

    const opened = await this.tabs.open(
      {
        id: assetId,
        editor: editor.name,
        ...this.#tabTitle(record),
        url: this.#editors.pageUrl(editor.name, assetId),
        icon: this.kinds.kindIcon(record.kind)
      },
      tabOptions
    );
    if (opened && reveal !== undefined) {
      this.#frames.reveal(assetId, reveal);
    }
    if (opened && tag !== undefined) {
      this.#frames.view(assetId, tag);
    }

    return opened;
  }

  async restoreTabs(): Promise<void> {
    const saved = this.#browserState.tabs;

    this.#restoring = true;
    try {
      for (const id of saved.ids) {
        if (this.tabs.size >= this.tabs.cap) {
          break;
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
      this.tabs.openPage(DEBUG_TAB_ID, { focus: false });
    }, { signal });
    play.log.addEventListener(PLAY_LOG_CHANGE, () => {
      this.tabs.markPageFailed(DEBUG_TAB_ID, play.log.failed);
    }, { signal });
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
      this.tabs.restorablePages()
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
