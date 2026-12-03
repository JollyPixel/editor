// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  query
} from "lit/decorators.js";
import type { ProjectSummary } from "@jolly-pixel/server";
import type { ContextMenuEntry } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import type { HostedProject } from "../../projects/HostedProject.ts";
import { projectOpens } from "../../projects/projectOpens.ts";
import type { ProjectsClient } from "../../projects/ProjectsClient.ts";
import {
  projectColor,
  projectTile,
  projectTileStyles
} from "../../projects/projectTile.ts";

@customElement("studio-project-switcher")
export class ProjectSwitcher extends LitElement {
  static override styles = [
    projectTileStyles,
    css`
      :host {
        display: flex;
        align-items: center;
        app-region: no-drag;
      }

      jolly-button {
        --jolly-control-height: 30px;
        --jolly-control-bg: transparent;
        --jolly-control-bg-hover: color-mix(
          in oklab,
          var(--studio-board) 80%,
          transparent
        );
        --jolly-control-bg-active: var(--studio-board);
      }

      .tile {
        width: 20px;
        height: 20px;
        margin-inline-end: var(--jolly-space-1);
        border-radius: var(--jolly-radius-md);
        font-size: 11px;
      }

      .slug {
        max-width: 18ch;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .chevron {
        color: var(--jolly-text-muted);
        transform: rotate(90deg);

        --jolly-icon-size: 12px;
      }
    `
  ];

  @property({ attribute: false })
  declare project: HostedProject | null;

  @query("jolly-context-menu")
  declare _menu: HTMLElementTagNameMap["jolly-context-menu"] | null;

  constructor() {
    super();
    this.project = null;
  }

  override render(): TemplateResult | typeof nothing {
    const project = this.project;
    if (project === null) {
      return nothing;
    }

    return html`
      <jolly-button
        title="Switch project"
        aria-haspopup="menu"
        @click=${(event: MouseEvent) => {
          void this.#openMenu(project, event);
        }}
      >
        ${projectTile(project.slug)}
        <span class="slug">${project.slug}</span>
        <jolly-icon class="chevron" name="chevron"></jolly-icon>
      </jolly-button>
      <jolly-context-menu
        label="Projects"
        @jolly-context-action=${(
          event: HTMLElementEventMap["jolly-context-action"]
        ) => location.assign(event.detail.id)}
      ></jolly-context-menu>
    `;
  }

  async #openMenu(
    project: HostedProject,
    event: MouseEvent
  ): Promise<void> {
    const trigger = event.currentTarget;
    if (!(trigger instanceof HTMLElement)) {
      return;
    }

    const others = await project.others().catch(() => null);
    const menu = this._menu;
    if (menu !== null) {
      menu.items = projectMenu(project.server, others);
      menu.openBelow(trigger);
    }
  }
}

function projectMenu(
  server: ProjectsClient,
  others: readonly ProjectSummary[] | null
): ContextMenuEntry[] {
  const menu: ContextMenuEntry[] = [
    {
      id: server.projectsPage.href,
      label: "All projects",
      icon: "folder"
    }
  ];
  if (others === null) {
    menu.push("separator", {
      id: "unreachable",
      label: "Could not load the other projects",
      disabled: true
    });

    return menu;
  }
  if (others.length > 0) {
    menu.push("separator");
  }
  for (const project of others) {
    menu.push({
      id: server.projectPage(project.slug).href,
      label: project.slug,
      swatch: {
        color: projectColor(project.slug)
      },
      disabled: !projectOpens(project)
    });
  }

  return menu;
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-switcher": ProjectSwitcher;
  }
}
