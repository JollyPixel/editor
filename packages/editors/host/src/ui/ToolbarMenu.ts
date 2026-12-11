// Import Third-party Dependencies
import type { Lantern } from "@jolly-pixel/lantern";
import type {
  MenuEntry,
  MenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type {
  EditorToolbarShell,
  EditorToolbarSources
} from "../session/EditorToolbarSources.ts";
import { windowShortcutLabel } from "../shell/windowShortcut.ts";
import { windowToggle } from "../shell/windowToggle.ts";
import {
  AssetMenu,
  type AssetAction
} from "./AssetMenu.ts";

// CONSTANTS
const kWindowAction = "window";
const kWelcomeAction = "lantern:welcome";
const kTourPrefix = "tour:";

type TourAction = `${typeof kTourPrefix}${string}`;

export type ToolbarAction =
  | AssetAction
  | TourAction
  | typeof kWindowAction
  | typeof kWelcomeAction;

export type ToolbarMenuSources = Pick<
  EditorToolbarSources,
  "targets" | "archives" | "lantern" | "shell"
>;

export class ToolbarMenu {
  static from(
    sources: ToolbarMenuSources
  ): ToolbarMenu | null {
    const { targets, archives, lantern, shell } = sources;
    if (targets === null && lantern.size === 0 && shell === null) {
      return null;
    }

    return new ToolbarMenu(
      targets === null ? null : new AssetMenu(targets, archives),
      lantern,
      shell
    );
  }

  readonly #assets: AssetMenu | null;
  readonly #lantern: Lantern;
  readonly #shell: EditorToolbarShell | null;

  private constructor(
    assets: AssetMenu | null,
    lantern: Lantern,
    shell: EditorToolbarShell | null
  ) {
    this.#assets = assets;
    this.#lantern = lantern;
    this.#shell = shell;
  }

  get entries(): MenuEntry<ToolbarAction>[] {
    const general = [...this.#windowEntries(), ...this.#tourEntries()];
    const assets = this.#assets?.entries ?? [];
    if (general.length === 0 || assets.length === 0) {
      return [...general, ...assets];
    }

    return [...general, "separator", ...assets];
  }

  async run(
    action: ToolbarAction
  ): Promise<void> {
    if (isTourAction(action)) {
      this.#lantern.start(this.#lantern.tour(action.slice(kTourPrefix.length)));
    }
    else if (action === kWelcomeAction) {
      await this.#lantern.showWelcome();
    }
    else if (action === kWindowAction) {
      this.#shell?.toggleWindow();
    }
    else {
      await this.#assets?.run(action);
    }
  }

  #windowEntries(): MenuEntry<ToolbarAction>[] {
    if (this.#shell === null) {
      return [];
    }

    const { icon, label } = windowToggle(!this.#shell.framed);

    return [
      {
        id: kWindowAction,
        label,
        icon,
        shortcut: windowShortcutLabel()
      }
    ];
  }

  #tourEntries(): MenuEntry<ToolbarAction>[] {
    const lantern = this.#lantern;
    if (lantern.size === 0) {
      return [];
    }

    const items: MenuEntry<ToolbarAction>[] = Array.from(lantern, (tour) => {
      const item: MenuItem<ToolbarAction> = {
        id: `${kTourPrefix}${tour.id}`,
        label: tour.title
      };

      return lantern.seen.has(tour) ? { ...item, icon: "check" } : item;
    });
    if (lantern.greeting !== null) {
      items.unshift({
        id: kWelcomeAction,
        label: "Welcome…"
      }, "separator");
    }

    return [
      {
        id: "tours",
        label: "Tours",
        icon: "help",
        items
      }
    ];
  }
}

function isTourAction(
  action: ToolbarAction
): action is TourAction {
  return action.startsWith(kTourPrefix);
}
