// Import Internal Dependencies
import type {
  FooterLink,
  PageContent,
  PageView
} from "../../pages/PageContent.ts";
import {
  failurePage,
  landingPage,
  relayPage,
  usernamePage
} from "../../pages/pages.ts";
import { NextPath } from "../../signin/NextPath.ts";
import "./preview.css";

// CONSTANTS
const kFooterLinks: FooterLink[] = [
  { label: "Terms of use", href: "#terms" },
  { label: "Privacy policy", href: "#privacy" }
];
const kProviders = [
  { id: "github", label: "GitHub" },
  { id: "google", label: "Google" }
];
const kInvitation = NextPath.parse("/p/demo/?invitation=preview");
const kLandingView = landingPage(kProviders, NextPath.HOME);
const kViews = new Map<string, PageView>([
  ["landing", kLandingView],
  ["invited", landingPage(kProviders, kInvitation)],
  ["local-only", landingPage([], NextPath.HOME)],
  ["username", usernamePage({
    provider: "GitHub",
    username: "octo-cat"
  })],
  ["username-taken", usernamePage({
    provider: "GitHub",
    username: "octo-cat",
    rejection: {
      kind: "username-taken",
      username: "octo-cat"
    }
  })],
  ["message", failurePage({ reason: "invitation-not-found" }).view],
  ["relay", relayPage(NextPath.HOME)]
]);

export function previewContent(
  url: URL
): PageContent {
  const requested = url.searchParams.get("view") ?? "";
  const view = kViews.get(requested);
  document.body.append(viewSwitcher(view === undefined ? "landing" : requested));

  return {
    view: view ?? kLandingView,
    footerLinks: kFooterLinks
  };
}

function viewSwitcher(
  current: string
): HTMLElement {
  const nav = document.createElement("nav");
  nav.className = "preview-views";
  nav.ariaLabel = "Preview views";
  for (const name of kViews.keys()) {
    const link = document.createElement("a");
    link.href = `?view=${name}`;
    link.textContent = name;
    if (name === current) {
      link.ariaCurrent = "page";
    }
    nav.append(link);
  }

  return nav;
}
