// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import {
  LINKS_CHANGE,
  type StudioProjectSettings
} from "../../project/StudioProjectSettings.ts";
import { ChangeController } from "../ChangeController.ts";
import { linkBadge } from "../linkBadge.ts";

// CONSTANTS
const kLinksLabel = "Project links";

@customElement("project-link-bar")
export class ProjectLinkBar extends LitElement {
  static override styles = css`
    :host {
      display: contents;
    }

    nav {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-1);
      min-height: 0;
      overflow-y: auto;
    }

    a {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 30px;
      height: 30px;
      border-radius: var(--jolly-radius-sm);
      color: var(--jolly-text);
      transition: background var(--jolly-duration-fast, 100ms) var(--jolly-easing, ease);

      --jolly-icon-size: 20px;
    }

    a:hover {
      background: var(--jolly-control-bg-hover);
    }

    a:focus-visible {
      outline: 2px solid var(--jolly-accent);
      outline-offset: 1px;
    }
  `;

  @property({ attribute: false })
  declare project: StudioProjectSettings | null;

  #project = new ChangeController<StudioProjectSettings>(this, LINKS_CHANGE);

  constructor() {
    super();
    this.project = null;
  }

  protected override willUpdate(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("project") && this.project !== null) {
      this.#project.attach(this.project);
    }
  }

  override render(): TemplateResult | typeof nothing {
    const urls = this.project?.links.urls ?? [];
    if (urls.length === 0) {
      return nothing;
    }

    return html`
      <nav aria-label=${kLinksLabel}>
        ${urls.map((url) => {
          const { label, icon } = linkBadge(url);

          return html`
            <a
              href=${url}
              target="_blank"
              rel="noopener noreferrer"
              title=${label}
              aria-label=${label}
            ><jolly-icon name=${icon}></jolly-icon></a>
          `;
        })}
      </nav>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "project-link-bar": ProjectLinkBar;
  }
}
