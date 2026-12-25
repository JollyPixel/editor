// Import Third-party Dependencies
import { AssetId } from "@jolly-pixel/asset";
import type { PreferenceOverrides } from "@jolly-pixel/preferences";
import {
  peerIdentity,
  type NotificationHandle,
  type NotificationInit,
  type Notifier,
  type PeerIdentity
} from "@jolly-pixel/ui";
import { errorMessage } from "@jolly-pixel/utils";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { EditorState } from "./EditorState.ts";
import { ShellProject } from "./ShellProject.ts";
import type { Appearance } from "../preferences/appearance/PageAppearance.ts";
import { ShellCatalog } from "./catalog/ShellCatalog.ts";
import {
  parseShellMessage,
  type FrameMessage,
  type LaunchMessage,
  type PlayScope,
  type PortReply,
  type ProfileCaptureRequest,
  type ShellMessage,
  type SnapshotRequest
} from "./protocol.ts";

export type ProfileCaptureHandler = (
  request: ProfileCaptureRequest
) => Promise<unknown>;
export type SnapshotHandler = (
  request: SnapshotRequest
) => Promise<Uint8Array<ArrayBuffer>>;

interface PortHandlers {
  "jolly-profile-capture": ProfileCaptureHandler;
  "jolly-snapshot": SnapshotHandler;
}

type PortRequestType = keyof PortHandlers;

type ShellEvents = {
  appearance: (appearance: Appearance) => void;
  project: (project: ShellProject) => void;
  visibility: (visible: boolean) => void;
  preferences: (scope: string, overrides: PreferenceOverrides) => void;
  view: (tag: string | null) => void;
  joinPeer: (personId: string) => void;
  followPeer: (personId: string | null) => void;
};

export interface RenewableClient {
  on(
    event: "unauthorized",
    listener: () => void
  ): unknown;
  reconnect(): void;
}

export interface ShellPort {
  postMessage(
    message: unknown,
    targetOrigin: string
  ): void;
}

export interface ShellChannelOptions {
  port: ShellPort;
  origin: string;
  /**
   * False when the shell opened the page in a window of its own.
   */
  framed: boolean;
  launch: LaunchMessage;
}

export class ShellChannel implements Notifier {
  readonly origin: string;
  readonly framed: boolean;
  readonly catalog: ShellCatalog | null;
  readonly console: MessagePort | null;
  readonly identity: PeerIdentity | null;
  readonly socket: URL | null;

  #port: ShellPort;
  #appearance: Appearance | null;
  #preferences: Readonly<Record<string, PreferenceOverrides>>;
  #project: ShellProject;
  #visible: boolean;
  #events = new Emitter<ShellEvents>();
  #refused = new Set<RenewableClient>();
  #unreadReveal: string | null;
  #revealListener: ((key: string) => void) | null = null;
  #unreadJoin: string | null;
  #followed: string | null;
  #portHandlers: Partial<PortHandlers> = {};
  #notifications = 0;

  constructor(
    options: ShellChannelOptions
  ) {
    const { port, origin, launch } = options;
    const { catalog, console: consolePort } = launch.ports;
    this.#port = port;
    this.origin = origin;
    this.framed = options.framed;
    this.catalog = catalog === undefined ? null : new ShellCatalog(catalog);
    this.console = consolePort ?? null;
    this.identity = launch.identity === null ?
      null :
      peerIdentity(
        launch.identity.username,
        launch.identity.peerId,
        launch.identity.avatar
      );
    this.socket = launch.socket === undefined ? null : new URL(launch.socket);
    this.#appearance = launch.appearance ?? null;
    this.#preferences = launch.preferences;
    this.#project = launch.project === undefined ?
      ShellProject.DEFAULT :
      new ShellProject(launch.project);
    this.#visible = launch.visible;
    this.#unreadReveal = launch.reveal ?? null;
    this.#unreadJoin = launch.joinPeer ?? null;
    this.#followed = launch.followPeer ?? null;
    window.addEventListener("message", (event) => {
      if (event.source === port && event.origin === origin) {
        const message = parseShellMessage(event.data);
        if (message !== undefined) {
          this.#receive(message, event.ports);
        }
      }
    });
  }

  openAsset(
    id: AssetId | string,
    reveal?: string
  ): void {
    this.#post({
      type: "jolly-open-asset",
      target: AssetId.from(id).value,
      ...reveal === undefined ? {} : { reveal }
    });
  }

  toggleConsole(): void {
    this.#post({
      type: "jolly-toggle-console"
    });
  }

  toggleWindow(): void {
    this.#post({
      type: "jolly-toggle-window"
    });
  }

  play(
    scope: PlayScope
  ): void {
    this.#post({
      type: "jolly-play",
      scope
    });
  }

  reportUnsaved(
    unsaved: boolean
  ): void {
    this.#post({
      type: "jolly-unsaved",
      unsaved
    });
  }

  reportState(
    state: EditorState
  ): void {
    this.#post({
      type: "jolly-editor-state",
      state
    });
  }

  reportMirrored(
    mirrored: boolean
  ): void {
    this.#post({
      type: "jolly-view-mirrored",
      mirrored
    });
  }

  startInEye(
    personId: string
  ): void {
    this.#post({
      type: "jolly-in-eye",
      personId
    });
  }

  updatePreferences(
    scope: string,
    patch: PreferenceOverrides
  ): void {
    this.#post({
      type: "jolly-update-preferences",
      scope,
      patch
    });
  }

  notify(
    init: NotificationInit
  ): NotificationHandle {
    this.#notifications += 1;
    const id = `notification-${this.#notifications}`;
    this.#post({
      type: "jolly-notification",
      id,
      notification: init
    });

    return {
      id,
      update: (patch) => this.#post({
        type: "jolly-notification-update",
        id,
        patch
      }),
      dismiss: () => this.#post({
        type: "jolly-notification-dismiss",
        id
      })
    };
  }

  renewWhenRefused(
    client: RenewableClient
  ): void {
    client.on("unauthorized", () => {
      this.#refused.add(client);
      this.#post({
        type: "jolly-session-refused"
      });
    });
  }

  onAppearance(
    listener: (appearance: Appearance) => void,
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    if (this.#appearance !== null) {
      listener(this.#appearance);
    }
    this.#listen("appearance", listener, signal);
  }

  onPreferences(
    listener: (scope: string, overrides: PreferenceOverrides) => void,
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    for (const [scope, overrides] of Object.entries(this.#preferences)) {
      listener(scope, overrides);
    }
    this.#listen("preferences", listener, signal);
  }

  onProject(
    listener: (project: ShellProject) => void,
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    listener(this.#project);
    this.#listen("project", listener, signal);
  }

  onVisibility(
    listener: (visible: boolean) => void,
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    listener(this.#visible);
    this.#listen("visibility", listener, signal);
  }

  onReveal(
    listener: (key: string) => void,
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    this.#revealListener = listener;
    signal.addEventListener("abort", () => {
      if (this.#revealListener === listener) {
        this.#revealListener = null;
      }
    }, { once: true });

    const unread = this.#unreadReveal;
    if (unread !== null) {
      this.#unreadReveal = null;
      listener(unread);
    }
  }

  onView(
    listener: (tag: string | null) => void,
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    this.#listen("view", listener, signal);
  }

  onJoinPeer(
    listener: (personId: string) => void,
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    const unread = this.#unreadJoin;
    this.#unreadJoin = null;
    if (unread !== null) {
      listener(unread);
    }
    this.#listen("joinPeer", listener, signal);
  }

  onFollowPeer(
    listener: (personId: string | null) => void,
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    listener(this.#followed);
    this.#listen("followPeer", listener, signal);
  }

  onProfileCapture(
    handler: ProfileCaptureHandler,
    signal: AbortSignal
  ): void {
    this.#handle("jolly-profile-capture", handler, signal);
  }

  onSnapshot(
    handler: SnapshotHandler,
    signal: AbortSignal
  ): void {
    this.#handle("jolly-snapshot", handler, signal);
  }

  #receive(
    message: ShellMessage,
    ports: readonly MessagePort[]
  ): void {
    switch (message.type) {
      case "jolly-appearance":
        this.#appearance = message.appearance;
        this.#events.emit("appearance", message.appearance);
        break;
      case "jolly-preferences":
        this.#preferences = {
          ...this.#preferences,
          [message.scope]: message.overrides
        };
        this.#events.emit("preferences", message.scope, message.overrides);
        break;
      case "jolly-session-renewed":
        this.#renew();
        break;
      case "jolly-reveal":
        this.#reveal(message.key);
        break;
      case "jolly-view":
        this.#events.emit("view", message.tag);
        break;
      case "jolly-follow-peer":
        this.#followed = message.personId;
        this.#events.emit("followPeer", message.personId);
        break;
      case "jolly-join-peer":
        this.#events.emit("joinPeer", message.personId);
        break;
      case "jolly-project":
        this.#project = new ShellProject(message.project);
        this.#events.emit("project", this.#project);
        break;
      case "jolly-visibility":
        if (message.visible !== this.#visible) {
          this.#visible = message.visible;
          this.#events.emit("visibility", message.visible);
        }
        break;
      case "jolly-profile-capture":
        void this.#answer(ports[0], "profile", this.#portHandlers[message.type], {
          frames: message.frames,
          timeoutMs: message.timeoutMs
        });
        break;
      case "jolly-snapshot":
        void this.#answer(ports[0], "take a snapshot", this.#portHandlers[message.type], {
          size: message.size,
          timeoutMs: message.timeoutMs
        }, (image) => [image.buffer]);
        break;
      default: {
        const unhandled: never = message;
        throw new Error(
          `Unhandled shell message: ${JSON.stringify(unhandled)}`
        );
      }
    }
  }

  #handle<TType extends PortRequestType>(
    type: TType,
    handler: PortHandlers[TType],
    signal: AbortSignal
  ): void {
    if (signal.aborted) {
      return;
    }

    this.#portHandlers[type] = handler;
    signal.addEventListener("abort", () => {
      if (this.#portHandlers[type] === handler) {
        delete this.#portHandlers[type];
      }
    }, { once: true });
  }

  async #answer<TRequest, TResult>(
    port: MessagePort | undefined,
    action: string,
    handler: ((request: TRequest) => Promise<TResult>) | undefined,
    request: TRequest,
    transfer: (result: TResult) => Transferable[] = () => []
  ): Promise<void> {
    if (port === undefined) {
      return;
    }

    let reply: PortReply<TResult>;
    try {
      if (handler === undefined) {
        throw new Error(`This editor is not ready to ${action} yet.`);
      }

      reply = {
        error: null,
        result: await handler(request)
      };
    }
    catch (error) {
      reply = {
        error: errorMessage(error),
        result: null
      };
    }
    port.postMessage(reply, reply.error === null ? transfer(reply.result) : []);
    port.close();
  }

  #renew(): void {
    const refused = [...this.#refused];
    this.#refused.clear();
    for (const client of refused) {
      client.reconnect();
    }
  }

  #reveal(
    key: string
  ): void {
    if (this.#revealListener === null) {
      this.#unreadReveal = key;
    }
    else {
      this.#revealListener(key);
    }
  }

  #listen<E extends keyof ShellEvents>(
    event: E,
    listener: ShellEvents[E],
    signal: AbortSignal
  ): void {
    signal.addEventListener(
      "abort",
      this.#events.subscribe(event, listener),
      { once: true }
    );
  }

  #post(
    message: FrameMessage
  ): void {
    this.#port.postMessage(message, this.origin);
  }
}
