// CONSTANTS
export const PAGE_CONTENT_ELEMENT_ID = "gate-content";

export interface FooterLink {
  label: string;
  /**
   * Absolute URL, or path on the public origin such as `/legal/terms.pdf`.
   */
  href: string;
}

export interface ProviderLink {
  id: string;
  label: string;
  href: string;
}

export interface LandingView {
  kind: "landing";
  invited: boolean;
  providers: ProviderLink[];
  localHref: string;
}

export interface UsernameView {
  kind: "username";
  provider: string;
  username: string;
  error: string | null;
  action: string;
  minLength: number;
  maxLength: number;
}

export interface MessageView {
  kind: "message";
  title: string;
  message: string;
  backHref: string;
}

export interface RelayView {
  kind: "relay";
  href: string;
}

export type PageView =
  | LandingView
  | UsernameView
  | MessageView
  | RelayView;

export interface PageContent {
  view: PageView;
  footerLinks: FooterLink[];
}

export function pageTitle(
  view: PageView
): string {
  switch (view.kind) {
    case "landing":
      return view.invited ? "You are invited" : "Sign in";
    case "username":
      return "Choose your username";
    case "message":
      return view.title;
    case "relay":
      return "Signing you in";
    default:
      return view satisfies never;
  }
}

export function pageRefresh(
  view: PageView
): string | null {
  return view.kind === "relay" ? view.href : null;
}
