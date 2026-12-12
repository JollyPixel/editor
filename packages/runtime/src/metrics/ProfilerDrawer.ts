// Import Third-party Dependencies
import type {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";
import { documentThemeMode } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/dock";
import "@jolly-pixel/ui/elements/pane";
import "@jolly-pixel/ui/elements/scope";

// Import Internal Dependencies
import type { RuntimeKeyboard } from "../contract/RuntimeBackend.ts";
import {
  Profiler,
  type ProfilerOptions
} from "./Profiler.ts";

// CONSTANTS
const kDefaultTitle = "Profiler";
const kDockSize = 220;
const kDockMinSize = 120;
const kDockMaxSize = 560;
const kDrawerZIndex = "1000";

export interface ProfilerDrawerOptions extends Omit<ProfilerOptions, "target" | "actions"> {
  /**
   * @default "Profiler"
   */
  title?: string;
  /**
   * Persists the size of the dock.
   */
  storageKey?: string;
  /**
   * Key code toggling the drawer, as `KeyboardEvent.code`.
   */
  toggleKey?: string;
  hidden?: boolean;
}

export class ProfilerDrawer extends Profiler {
  #root: HTMLElement;
  #dock: HTMLElementTagNameMap["jolly-dock"];
  #keyboard: RuntimeKeyboard;
  #toggleKey: string | null;

  #onToggleKey = (
    event: KeyboardEvent
  ): void => {
    if (!event.repeat) {
      this.hidden = !this.hidden;
    }
  };

  constructor(
    recorder: StatsRecorder,
    captures: CaptureRecorder,
    keyboard: RuntimeKeyboard,
    options: ProfilerDrawerOptions = {}
  ) {
    const pane = createPane(options.title ?? kDefaultTitle);
    super(recorder, captures, { ...options, target: pane });

    this.#dock = createDock(pane, options.storageKey ?? "");
    this.#root = createScope(this.#dock);
    this.#keyboard = keyboard;
    this.#toggleKey = options.toggleKey ?? null;
    this.hidden = options.hidden ?? false;
    document.body.append(this.#root);

    if (this.#toggleKey !== null) {
      keyboard.on(this.#toggleKey, this.#onToggleKey);
    }
  }

  get hidden(): boolean {
    return this.#dock.hidden === true;
  }

  set hidden(
    value: boolean
  ) {
    this.#dock.hidden = value;
  }

  override dispose(): void {
    if (this.#toggleKey !== null) {
      this.#keyboard.off(this.#toggleKey, this.#onToggleKey);
      this.#toggleKey = null;
    }
    super.dispose();
    this.#root.remove();
  }
}

function createPane(
  title: string
): HTMLElement {
  const pane = document.createElement("jolly-pane");
  pane.key = "profiler";
  pane.heading = title;
  pane.locked = true;

  return pane;
}

function createDock(
  pane: HTMLElement,
  storageKey: string
): HTMLElementTagNameMap["jolly-dock"] {
  const dock = document.createElement("jolly-dock");
  dock.side = "bottom";
  dock.overlay = true;
  dock.size = kDockSize;
  dock.minSize = kDockMinSize;
  dock.maxSize = kDockMaxSize;
  dock.storageKey = storageKey;
  dock.style.position = "fixed";
  dock.style.zIndex = kDrawerZIndex;
  dock.append(pane);

  return dock;
}

function createScope(
  dock: HTMLElement
): HTMLElement {
  const scope = document.createElement("jolly-scope");
  scope.style.display = "contents";
  const theme = documentThemeMode();
  if (theme !== null) {
    scope.setAttribute("theme", theme);
  }
  scope.append(dock);

  return scope;
}
