// Import Third-party Dependencies
import type {
  DesktopFrameEntry,
  DesktopFrameItem
} from "@jolly-pixel/editor.host/desktop-frame";

// Import Internal Dependencies
import type { Desk } from "../AppPages.ts";
import type { AnyPageCalls } from "../../ipc/pages.ts";

export interface FramePage {
  reload(): void;
  toggleDevTools(): void;
}

export interface FrameTargets {
  connections: { show(): void; };
  server: { show(): void; };
  quit(): void;
}

interface FrameAction extends DesktopFrameItem {
  run(page: FramePage): void;
}

type FrameEntry = FrameAction | "separator";

export class FrameMenu {
  #entries: readonly FrameEntry[];

  constructor(
    targets: FrameTargets
  ) {
    this.#entries = [
      {
        id: "connections",
        label: "Connections",
        run: () => targets.connections.show()
      },
      {
        id: "server",
        label: "Local server",
        run: () => targets.server.show()
      },
      "separator",
      {
        id: "reload",
        label: "Reload",
        run: (page) => page.reload()
      },
      {
        id: "devtools",
        label: "Developer tools",
        run: (page) => page.toggleDevTools()
      },
      "separator",
      {
        id: "quit",
        label: "Quit",
        run: () => targets.quit()
      }
    ];
  }

  pageDesk(
    page: FramePage
  ): Desk<AnyPageCalls["frame"]> {
    return {
      menu: () => this.#entries.map(listed),
      run: (id) => this.#action(id).run(page)
    };
  }

  #action(
    id: string
  ): FrameAction {
    const action = this.#entries.find(
      (entry): entry is FrameAction => entry !== "separator" && entry.id === id
    );
    if (action === undefined) {
      throw new Error(`No menu item "${id}".`);
    }

    return action;
  }
}

function listed(
  entry: FrameEntry
): DesktopFrameEntry {
  return entry === "separator" ?
    entry :
    {
      id: entry.id,
      label: entry.label
    };
}
