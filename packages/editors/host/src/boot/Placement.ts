// Import Third-party Dependencies
import { KeyboardLayoutStore } from "@jolly-pixel/controls";
import type { Lantern } from "@jolly-pixel/lantern";
import { Preferences } from "@jolly-pixel/preferences";
import {
  NotificationQueue,
  type Notifier
} from "@jolly-pixel/ui";
import { ColorPicker } from "@jolly-pixel/ui/elements/color-picker";
import "@jolly-pixel/ui/elements/notifications";
import { Teardown } from "@jolly-pixel/utils";
import type { AssetRoomLease } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { forwardConsole } from "../console/forwardConsole.ts";
import { forwardPlayShortcut } from "../shell/playShortcut.ts";
import { forwardWindowShortcut } from "../shell/windowShortcut.ts";
import { mountFrameEdges } from "../shell/frame/mountFrameEdges.ts";
import { mountFollowingLook } from "../shell/frame/mountFollowingLook.ts";
import { mountWindowFrame } from "../shell/frame/mountWindowFrame.ts";
import {
  mountConsole,
  type PageConsole
} from "../console/mountConsole.ts";
import type { HostLogger } from "../debug/readDebugLogger.ts";
import type { EditorLaunch } from "../launch/EditorLaunch.ts";
import {
  PageHistory,
  type LaunchHistory
} from "../launch/LaunchHistory.ts";
import type { ShellChannel } from "../shell/ShellChannel.ts";
import { LocalPreferences } from "../preferences/LocalPreferences.ts";
import {
  CAMERA_PREFERENCES,
  LANTERN_PREFERENCES
} from "../preferences/hostPreferences.ts";
import { PreferenceStorage } from "../preferences/adapters/PreferenceStorage.ts";
import { followColorPickerPreferences } from "../preferences/adapters/followColorPickerPreferences.ts";
import { followPeoplePreferences } from "../preferences/adapters/followPeoplePreferences.ts";
import { LastOpenedLaunchSource } from "../launch/sources/LastOpenedLaunchSource.ts";
import { EditorAccess } from "../session/EditorAccess.ts";
import type { AssetLeases } from "../lease/AssetLeases.ts";
import type { ConnectionStatus } from "../connection/ConnectionStatus.ts";
import {
  EditorTags,
  type EditorTagsCatalog
} from "../session/EditorTags.ts";
import {
  EditorTargets,
  type EditorTargetsCatalog
} from "../session/EditorTargets.ts";
import {
  EditorToolbarSources,
  type EditorToolbarArchives,
  type EditorToolbarProfiler
} from "../ui/EditorToolbarSources.ts";
import { mountLantern } from "../ui/lantern/mountLantern.ts";
import { provideTourKeys } from "../ui/lantern/provideTourKeys.ts";
import type { EditorContext } from "../contract/EditorDefinition.ts";
import type { MountRequest } from "../mount/MountedEditor.ts";
import type { PageState } from "../mount/PageState.ts";
import type { OfflineMode } from "../connection/OfflineMode.ts";

// CONSTANTS
const kSavedReportDelayMs = 400;

export type UnsavedLeases = Pick<AssetLeases, "unsaved" | "subscribe">;

export interface PlacedSession {
  readonly catalog: EditorTargetsCatalog & EditorTagsCatalog;
  readonly offline: OfflineMode | null;
  readonly assets: Pick<AssetLeases, "unsaved">;
  readonly connectionStatus: ConnectionStatus | null;
  readonly target: Pick<AssetRoomLease, "record" | "room">;
}

export interface PlacedRequest extends Omit<MountRequest, "session"> {
  readonly session: PlacedSession;
}

export interface PlacedToolbarSources {
  archives: EditorToolbarArchives;
  /**
   * @default null
   */
  profiler?: EditorToolbarProfiler | null;
}

export type PlacedContext = Pick<
  EditorContext,
  | "toolbar"
  | "access"
  | "shell"
  | "commands"
  | "lantern"
  | "preferences"
  | "keyboardLayout"
  | "notifications"
>;

export interface PlacementOptions {
  page: Pick<PageState, "follow">;
  logger: HostLogger;
}

export class Placement {
  readonly history: LaunchHistory;

  readonly #shell: ShellChannel | null;
  readonly #shared: boolean;
  readonly #keyboardLayout = new KeyboardLayoutStore();
  readonly #teardown = new Teardown();
  readonly #console: PageConsole;
  readonly #preferences: Preferences;
  readonly #lantern: Lantern;
  readonly #notifications: Notifier;

  constructor(
    launch: EditorLaunch,
    options: PlacementOptions
  ) {
    const shell = launch.shell;
    const teardown = this.#teardown;
    this.#shell = shell;
    this.#shared = launch.credential !== null;
    this.history = new PageHistory(shell === null ? "push" : "replace");
    try {
      this.#reportState(options.page);
      const pageConsole = shell === null ?
        mountConsole({
          logger: options.logger.child({ namespace: "host.console" })
        }) :
        forwardConsole(shell);
      teardown.defer(() => pageConsole.dispose());
      if (shell !== null) {
        teardown.defer(forwardPlayShortcut((scope) => shell.play(scope)));
        teardown.defer(forwardWindowShortcut(() => shell.toggleWindow()));
        teardown.defer(shell.framed ? mountFrameEdges() : mountWindowFrame());
        teardown.defer(mountFollowingLook());
      }
      this.#console = pageConsole;
      this.#preferences = this.#openPreferences();
      this.#notifications = this.#openNotifications();
      const pageLantern = mountLantern({
        commands: pageConsole.commands,
        notifications: this.#notifications,
        storage: new PreferenceStorage(
          this.#preferences,
          LANTERN_PREFERENCES,
          "seen"
        ),
        logger: options.logger.child({ namespace: "host.lantern" })
      });
      teardown.defer(() => pageLantern.dispose());
      this.#lantern = pageLantern.lantern;
      teardown.defer(this.#keyboardLayout.watch(window));
      teardown.defer(provideTourKeys({
        lantern: this.#lantern,
        preferences: this.#preferences,
        scope: CAMERA_PREFERENCES,
        layout: this.#keyboardLayout
      }));
      teardown.defer(followPeoplePreferences(this.#preferences));
      teardown.defer(followColorPickerPreferences(
        ColorPicker,
        this.#preferences
      ));
    }
    catch (error) {
      this.dispose();

      throw error;
    }
  }

  context(
    request: PlacedRequest,
    sources: PlacedToolbarSources
  ): PlacedContext {
    const access = new EditorAccess({
      target: request.session.target.room,
      notifications: this.#notifications
    });
    request.own(() => access.dispose());
    const toolbar = this.#toolbar(request, sources, access);
    request.own(() => toolbar.dispose());
    const preferences = this.#preferences.view();
    request.own(() => preferences.dispose());

    return {
      toolbar,
      access,
      shell: this.#shell,
      commands: this.#console.commands,
      lantern: this.#lantern,
      preferences,
      keyboardLayout: this.#keyboardLayout,
      notifications: this.#notifications
    };
  }

  guardUnsaved(
    assets: UnsavedLeases
  ): void {
    const shell = this.#shell;
    if (shell !== null) {
      this.#teardown.defer(reportUnsaved(shell, assets));
      if (shell.framed) {
        return;
      }
    }

    window.addEventListener("beforeunload", (event) => {
      if (assets.unsaved) {
        event.preventDefault();
      }
    }, { signal: this.#teardown.signal });
  }

  rememberOpened(
    session: Pick<PlacedSession, "offline" | "target">
  ): void {
    if (session.offline !== null) {
      const { kind, id } = session.target.record;
      LastOpenedLaunchSource.remember(kind, id);
    }
  }

  dispose(): void {
    this.#teardown.run();
  }

  #toolbar(
    request: PlacedRequest,
    sources: PlacedToolbarSources,
    access: EditorAccess
  ): EditorToolbarSources {
    const { launch, session, navigator } = request;
    const { catalog, assets } = session;
    const { id, kind } = session.target.record;

    return new EditorToolbarSources({
      targets: this.#shared || this.#shell !== null ?
        null :
        new EditorTargets({
          catalog,
          accepts: kind,
          current: id,
          navigator
        }),
      archives: sources.archives,
      tags: this.#shared || session.offline !== null ?
        null :
        new EditorTags({
          catalog,
          assetId: id,
          viewing: launch.tag,
          unsaved: () => assets.unsaved,
          navigator
        }),
      connectionStatus: session.connectionStatus,
      access,
      lantern: this.#lantern,
      shell: this.#shell,
      profiler: sources.profiler ?? null
    });
  }

  #reportState(
    page: Pick<PageState, "follow">
  ): void {
    const shell = this.#shell;
    if (shell !== null) {
      page.follow(
        (state) => shell.reportState(state),
        this.#teardown.signal
      );
    }
  }

  #openNotifications(): Notifier {
    if (this.#shell !== null) {
      return this.#shell;
    }

    const queue = new NotificationQueue();
    const stack = document.createElement("jolly-notifications");
    (document.querySelector("jolly-scope") ?? document.body).append(stack);
    stack.attach(queue);
    this.#teardown.defer(() => {
      queue.dispose();
      stack.remove();
    });

    return queue;
  }

  #openPreferences(): Preferences {
    const shell = this.#shell;
    if (shell === null) {
      const local = new LocalPreferences();
      this.#teardown.defer(() => local[Symbol.dispose]());

      return local.preferences;
    }

    const preferences = new Preferences({
      write: (change) => shell.updatePreferences(change.scope, change.patch)
    });
    shell.onPreferences(
      (scope, overrides) => preferences.receive(scope, overrides),
      this.#teardown.signal
    );

    return preferences;
  }
}

function reportUnsaved(
  shell: ShellChannel,
  assets: UnsavedLeases
): () => void {
  let reported = false;
  let saving: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = assets.subscribe("unsaved", (unsaved) => {
    clearTimeout(saving);
    saving = undefined;
    if (unsaved && !reported) {
      reported = true;
      shell.reportUnsaved(true);
    }
    else if (!unsaved && reported) {
      saving = setTimeout(() => {
        reported = false;
        shell.reportUnsaved(false);
      }, kSavedReportDelayMs);
    }
  });

  return () => {
    clearTimeout(saving);
    unsubscribe();
  };
}
