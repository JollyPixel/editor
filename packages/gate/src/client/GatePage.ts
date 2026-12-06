// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult
} from "lit";
import {
  customElement,
  property
} from "lit/decorators.js";
import "@jolly-pixel/ui/elements/button";

// Import Internal Dependencies
import {
  pageTitle,
  type FooterLink,
  type LandingView,
  type MessageView,
  type PageContent,
  type PageView,
  type RelayView,
  type UsernameView
} from "../pages/PageContent.ts";
import { gatePageStyles } from "./GatePage.styles.ts";
import logoUrl from "./assets/logo.png";

// CONSTANTS
const kMarkTones = new Set(["github", "google", "local"]);

@customElement("gate-page")
export class GatePage extends LitElement {
  static override styles = gatePageStyles;

  @property({ attribute: false })
  declare content: PageContent | undefined;

  override render(): TemplateResult {
    return html`
      <main>
        <img class="logo" alt="JollyPixel" width="252" height="252" src=${logoUrl}>
        <div class="tag">
          <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>Studio
        </div>
        ${this.content === undefined ? nothing : html`
          ${renderView(this.content.view)}
          ${renderFooter(this.content.footerLinks)}
        `}
      </main>
    `;
  }

  protected override updated(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("content") && this.content?.view.kind === "username") {
      this.renderRoot.querySelector("input")?.focus();
    }
  }
}

function renderView(
  view: PageView
): TemplateResult {
  switch (view.kind) {
    case "landing":
      return renderLanding(view);
    case "username":
      return renderUsername(view);
    case "message":
      return renderMessage(view);
    case "relay":
      return renderRelay(view);
    default:
      return view satisfies never;
  }
}

function renderLanding(
  view: LandingView
): TemplateResult {
  return html`
    <h1>${view.invited ? "You are invited" : "Welcome to JollyPixel"}</h1>
    <p>${view.invited ?
      "Sign in or create your account to join the project." :
      "Sign in to open the studio and your projects."}</p>
    <nav class="choices" aria-label="Sign-in methods">
      ${view.providers.map((provider) => html`
        <a class="choice" href=${provider.href}>
          ${renderMark(provider.id, provider.label.charAt(0))}Continue with ${provider.label}
        </a>
      `)}
      ${view.providers.length === 0 ? nothing : html`
        <div class="or" aria-hidden="true">or</div>
      `}
      <a class="choice" href=${view.localHref}>
        ${renderMark("local", "J")}Sign in with a JollyPixel account
      </a>
    </nav>
    ${view.invited ? nothing : html`
      <p class="note">Received an invitation? Open the link it contains to join your project.</p>
    `}
  `;
}

function renderUsername(
  view: UsernameView
): TemplateResult {
  return html`
    <h1>${pageTitle(view)}</h1>
    <p>${view.provider} confirmed who you are. Pick the name other people will see in the studio.</p>
    <form method="post" action=${view.action}>
      <label for="username">Username</label>
      <input
        id="username"
        name="username"
        value=${view.username}
        required
        minlength=${view.minLength}
        maxlength=${view.maxLength}
        autocomplete="username"
        autocapitalize="off"
        spellcheck="false"
      >
      ${view.error === null ? nothing : html`
        <p class="error" role="alert">${view.error}</p>
      `}
      <jolly-button type="submit" variant="accent">Create my account</jolly-button>
    </form>
  `;
}

function renderMessage(
  view: MessageView
): TemplateResult {
  return html`
    <h1>${pageTitle(view)}</h1>
    <p>${view.message}</p>
    <nav class="choices">
      <a class="choice plain" href=${view.backHref}>Back to sign-in</a>
    </nav>
  `;
}

function renderRelay(
  view: RelayView
): TemplateResult {
  return html`
    <h1>${pageTitle(view)}</h1>
    <nav class="choices">
      <a class="choice plain" href=${view.href}>Continue</a>
    </nav>
  `;
}

function renderMark(
  tone: string,
  letter: string
): TemplateResult {
  return html`
    <span
      class="mark"
      data-tone=${kMarkTones.has(tone) ? tone : nothing}
      aria-hidden="true"
    >${letter}</span>
  `;
}

function renderFooter(
  links: readonly FooterLink[]
): TemplateResult | typeof nothing {
  return links.length === 0 ? nothing : html`
    <footer>
      <span>JollyPixel</span>${links.map((link) => html`<a href=${link.href}>${link.label}</a>`)}
    </footer>
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "gate-page": GatePage;
  }
}
