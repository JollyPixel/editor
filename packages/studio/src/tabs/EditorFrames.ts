// Import Third-party Dependencies
import {
  EDITOR_WINDOW_NAME_PREFIX,
  PageAppearance,
  parseFrameMessage,
  readDebugLogger,
  type Appearance,
  type CatalogShare,
  type FrameConsoles,
  type HostLogger,
  type LaunchIdentity,
  type LaunchPorts,
  type ProfileCaptureRequest,
  type ShellCommand,
  type ShellProjectJSON,
  type SnapshotRequest
} from "@jolly-pixel/editor.host";
import type { PreferenceOverrides, Preferences } from "@jolly-pixel/preferences";
import type { Notifier } from "@jolly-pixel/ui";
import type { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import type { EditorTab } from "./EditorTabs.ts";
import { EditorFrame } from "./EditorFrame.ts";
import { EditorWindow } from "./EditorWindow.ts";
import { IframeTarget } from "./IframeTarget.ts";
import { FrameNotifications } from "./FrameNotifications.ts";
import {
  LAYERS_CHANGE,
  RUNTIME_OPTIONS_CHANGE,
  type SharedSections
} from "../project/StudioProjectSettings.ts";

// CONSTANTS
const kMinWindowWidth = 640;
const kMinWindowHeight = 480;
const kGripOffsetX = 120;
const kGripOffsetY = 12;

export interface ScreenPoint {
  screenX: number;
  screenY: number;
}

export interface EditorFramesOptions {
  container: HTMLElement;
  /**
   * @default location.origin
   */
  launchOrigin?: string;
  /**
   * @default new PageAppearance()
   */
  appearance?: PageAppearance;
  /**
   * Served to each frame through a port sent with its launch.
   */
  share: Pick<CatalogShare, "serve">;
  /**
   * Read at each launch, so every frame joins as the same peer.
   * @default () => null
   */
  identity?: () => LaunchIdentity | null;
  /**
   * Where the frames open their connection.
   */
  socket: URL;
  consoles?: Pick<FrameConsoles, "connect" | "focus">;
  /**
   * Sent with each launch, and every later change pushed to every frame
   * whose editor reads that scope.
   */
  preferences: Preferences;
  /**
   * Sent with each launch, and every later change pushed to every frame.
   */
  sharedSections: SharedSections;
  /**
   * Which scopes each editor reads, and so may update.
   */
  scopes: Pick<PreferenceScopes, "readBy">;
  onShellCommand?: (command: ShellCommand, from: string) => void;
  /**
   * Shows the frames' notifications, each named by its frame's title.
   */
  notifications: Notifier;
  /**
   * @default readDebugLogger()
   */
  logger?: HostLogger;
}

interface TabFrame {
  frame: EditorFrame;
  editorWindow: EditorWindow | null;
}

export class EditorFrames {
  #container: HTMLElement;
  #launchOrigin: string;
  #appearance: PageAppearance;
  #share: Pick<CatalogShare, "serve">;
  #identity: () => LaunchIdentity | null;
  #socket: URL;
  #consoles: Pick<FrameConsoles, "connect" | "focus"> | undefined;
  #preferences: Preferences;
  #sharedSections: SharedSections;
  #scopes: Pick<PreferenceScopes, "readBy">;
  #stopPreferences: () => void;
  #onShellCommand: ((command: ShellCommand, from: string) => void) | undefined;
  #notifications: FrameNotifications;
  #logger: HostLogger;
  #frames = new Map<string, TabFrame>();
  #shown: string | null = null;
  #listening = new AbortController();

  constructor(
    options: EditorFramesOptions
  ) {
    this.#container = options.container;
    this.#launchOrigin = options.launchOrigin ?? location.origin;
    this.#appearance = options.appearance ?? new PageAppearance();
    this.#share = options.share;
    this.#identity = options.identity ?? (() => null);
    this.#socket = options.socket;
    this.#consoles = options.consoles;
    this.#preferences = options.preferences;
    this.#sharedSections = options.sharedSections;
    this.#scopes = options.scopes;
    this.#onShellCommand = options.onShellCommand;
    this.#notifications = new FrameNotifications(options.notifications);
    this.#logger = (options.logger ?? readDebugLogger()).child({
      namespace: "studio.tabs"
    });

    const { signal } = this.#listening;
    window.addEventListener("message", this.#onMessage, { signal });
    window.addEventListener("pagehide", this.#closeWindows, { signal });
    this.#appearance.watch(this.#shareAppearance, signal);
    for (const change of [LAYERS_CHANGE, RUNTIME_OPTIONS_CHANGE]) {
      this.#sharedSections.addEventListener(
        change,
        this.#shareProject,
        { signal }
      );
    }
    this.#stopPreferences = this.#preferences.subscribe(
      this.#sharePreferences
    );
  }

  show(
    tab: EditorTab | null
  ): boolean {
    const created = tab !== null && !this.#frames.has(tab.id);
    if (created) {
      this.#frames.set(tab.id, {
        frame: this.#createFrame(tab),
        editorWindow: null
      });
    }
    this.#shown = tab?.id ?? null;
    for (const [id, { frame }] of this.#frames) {
      frame.show(id === this.#shown);
    }
    this.#consoles?.focus(tab?.id ?? null);

    return created;
  }

  retitle(
    id: string,
    title: string
  ): void {
    this.#frames.get(id)?.frame.retitle(title);
  }

  reveal(
    id: string,
    key: string
  ): void {
    this.#frames.get(id)?.frame.reveal(key);
  }

  view(
    id: string,
    tag: string
  ): void {
    this.#frames.get(id)?.frame.view(tag);
  }

  joinPeer(
    id: string,
    personId: string
  ): void {
    this.#frames.get(id)?.frame.joinPeer(personId);
  }

  followPeer(
    id: string,
    personId: string | null
  ): void {
    this.#frames.get(id)?.frame.followPeer(personId);
  }

  captureProfile(
    id: string,
    request: ProfileCaptureRequest
  ): Promise<unknown> {
    const frame = this.#frames.get(id)?.frame;
    if (frame === undefined) {
      return Promise.reject(new Error(`Asset ${id} has no editor running in the studio: show its tab.`));
    }

    return frame.captureProfile(request);
  }

  shows(
    id: string
  ): boolean {
    return this.#frames.get(id)?.frame.showing ?? false;
  }

  snapshot(
    id: string,
    request: SnapshotRequest
  ): Promise<Uint8Array<ArrayBuffer>> {
    const frame = this.#frames.get(id)?.frame;
    if (frame === undefined) {
      return Promise.reject(new Error(`Asset ${id} has no editor running in the studio: show its tab.`));
    }

    return frame.snapshot(request);
  }

  notifySessionRenewed(): void {
    for (const { frame } of this.#frames.values()) {
      frame.post({
        type: "jolly-session-renewed"
      });
    }
  }

  sharePreferences(
    scope: string
  ): void {
    this.#sharePreferences(scope, this.#preferences.overrides(scope));
  }

  moveToWindow(
    tab: EditorTab,
    onClosed: () => void,
    at: ScreenPoint | null = null
  ): boolean {
    if (this.inWindow(tab.id)) {
      return false;
    }

    const popup = window.open(
      tab.url,
      `${EDITOR_WINDOW_NAME_PREFIX}${tab.id}`,
      this.#windowFeatures(at)
    );
    if (popup === null) {
      return false;
    }

    this.remove(tab.id);
    const editorWindow = new EditorWindow({
      popup,
      url: tab.url,
      container: this.#container,
      onClosed: () => {
        this.remove(tab.id);
        onClosed();
      }
    });
    const frame = new EditorFrame({
      id: tab.id,
      target: editorWindow,
      title: tab.label,
      reads: this.#scopes.readBy(tab.editor),
      origin: this.#launchOrigin
    });
    this.#frames.set(tab.id, {
      frame,
      editorWindow
    });
    frame.show(tab.id === this.#shown);

    return true;
  }

  inWindow(
    id: string
  ): boolean {
    return this.#editorWindow(id) !== null;
  }

  focusWindow(
    id: string
  ): boolean {
    const editorWindow = this.#editorWindow(id);
    editorWindow?.focus();

    return editorWindow !== null;
  }

  moveBack(
    id: string
  ): boolean {
    const editorWindow = this.#editorWindow(id);
    editorWindow?.close();

    return editorWindow !== null;
  }

  reloadWindow(
    id: string
  ): boolean {
    const editorWindow = this.#editorWindow(id);
    editorWindow?.reload();

    return editorWindow !== null;
  }

  remove(
    id: string
  ): void {
    this.#notifications.release(id);
    this.#frames.get(id)?.frame.dispose();
    this.#frames.delete(id);
  }

  dispose(): void {
    this.#listening.abort();
    this.#stopPreferences();
    this.#notifications.dispose();
    for (const { frame } of this.#frames.values()) {
      frame.dispose();
    }
    this.#frames.clear();
  }

  #editorWindow(
    id: string
  ): EditorWindow | null {
    return this.#frames.get(id)?.editorWindow ?? null;
  }

  #createFrame(
    tab: EditorTab
  ): EditorFrame {
    const element = document.createElement("iframe");
    element.allow = "keyboard-map";
    element.src = tab.url;
    this.#container.append(element);

    return new EditorFrame({
      id: tab.id,
      target: new IframeTarget(element),
      title: tab.label,
      reads: this.#scopes.readBy(tab.editor),
      origin: this.#launchOrigin
    });
  }

  #windowFeatures(
    at: ScreenPoint | null
  ): string {
    const width = Math.max(this.#container.clientWidth, kMinWindowWidth);
    const height = Math.max(this.#container.clientHeight, kMinWindowHeight);
    const features = `popup,width=${width},height=${height}`;
    if (at === null) {
      return features;
    }

    const left = Math.round(at.screenX - kGripOffsetX);
    const top = Math.round(at.screenY - kGripOffsetY);

    return `${features},left=${left},top=${top}`;
  }

  #launch(
    frame: EditorFrame
  ): void {
    frame.closePorts();
    this.#notifications.release(frame.id);
    const catalog = new MessageChannel();
    const ports: LaunchPorts = {
      catalog: catalog.port2
    };
    const stops = [this.#share.serve(catalog.port1)];
    if (this.#consoles !== undefined) {
      const consoleChannel = new MessageChannel();
      ports.console = consoleChannel.port2;
      stops.push(this.#consoles.connect(frame.id, consoleChannel.port1));
    }
    frame.launch({
      type: "jolly-launch",
      target: frame.id,
      appearance: this.#appearance.toJSON(),
      identity: this.#identity(),
      socket: this.#socket.href,
      preferences: Object.fromEntries(
        [...this.#preferences].filter(([scope]) => frame.reads.has(scope))
      ),
      project: this.#project,
      ports
    }, stops);
  }

  #command(
    frame: EditorFrame,
    command: ShellCommand
  ): void {
    this.#logger.debug("shell command", {
      from: frame.id,
      ...command
    });
    this.#onShellCommand?.(command, frame.id);
  }

  readonly #onMessage = (
    event: MessageEvent
  ): void => {
    const frame = [...this.#frames.values()].find(
      (candidate) => candidate.frame.accepts(event)
    )?.frame;
    if (frame === undefined) {
      return;
    }
    const message = parseFrameMessage(event.data);
    if (message === undefined) {
      return;
    }

    switch (message.type) {
      case "jolly-ready":
        this.#logger.debug("launch posted", {
          target: frame.id,
          origin: this.#launchOrigin
        });
        this.#launch(frame);
        break;
      case "jolly-notification":
      case "jolly-notification-update":
      case "jolly-notification-dismiss":
        this.#notifications.receive(frame.id, frame.title, message);
        break;
      case "jolly-update-preferences":
        if (frame.reads.has(message.scope)) {
          this.#command(frame, message);
        }
        break;
      default:
        this.#command(frame, message);
    }
  };

  readonly #closeWindows = (): void => {
    for (const [id, { editorWindow }] of [...this.#frames]) {
      if (editorWindow !== null) {
        this.remove(id);
      }
    }
  };

  readonly #sharePreferences = (
    scope: string,
    overrides: PreferenceOverrides
  ): void => {
    for (const { frame } of this.#frames.values()) {
      if (frame.reads.has(scope)) {
        frame.post({
          type: "jolly-preferences",
          scope,
          overrides
        });
      }
    }
  };

  get #project(): ShellProjectJSON {
    const { layers, runtimeOptions } = this.#sharedSections;

    return {
      layers,
      runtimeOptions
    };
  }

  readonly #shareProject = (): void => {
    const project = this.#project;
    for (const { frame } of this.#frames.values()) {
      frame.post({
        type: "jolly-project",
        project
      });
    }
  };

  readonly #shareAppearance = (
    appearance: Appearance
  ): void => {
    for (const { frame } of this.#frames.values()) {
      frame.post({
        type: "jolly-appearance",
        appearance
      });
    }
  };
}
