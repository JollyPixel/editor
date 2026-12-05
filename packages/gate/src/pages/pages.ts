// Import Third-party Dependencies
import { Username } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import { projectTarget } from "../signin/nextPath.ts";
import {
  SafeHtml,
  html
} from "./html.ts";

// CONSTANTS
export const GATE_URL_PATH = "/_gate/";
const kStyle = new SafeHtml(`
:root{color-scheme:dark}
*{box-sizing:border-box}
html{min-height:100%;background:#17181c}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;
font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#e8e8ec;
background:radial-gradient(circle at 50% 0,#2a2c35 0,#17181c 60%)}
main{width:100%;max-width:380px;text-align:center}
h1{margin:0 0 8px;font-size:1.5rem;font-weight:700;letter-spacing:.01em}
p{margin:0 0 24px;color:#a8a9b4}
.brand{margin:0 0 32px;font-size:.85rem;font-weight:600;letter-spacing:.2em;
text-transform:uppercase;color:#8b8cf0}
.actions{display:grid;gap:12px}
.button,button{display:block;width:100%;padding:12px 16px;border:1px solid #3a3c47;
border-radius:8px;background:#22242c;color:#e8e8ec;font:inherit;font-weight:600;
text-decoration:none;cursor:pointer}
.button:hover,button:hover,.button:focus-visible,button:focus-visible{
border-color:#8b8cf0;outline:none}
.primary{background:#5b5cd6;border-color:#5b5cd6}
.secondary{background:transparent;color:#a8a9b4;font-weight:500}
form{display:grid;gap:12px;text-align:left}
label{font-size:.9rem;color:#a8a9b4}
input{width:100%;padding:12px;border:1px solid #3a3c47;border-radius:8px;
background:#101115;color:#e8e8ec;font:inherit}
input:focus{border-color:#8b8cf0;outline:none}
.error{margin:0;color:#ff8a8a;font-size:.9rem}
footer{margin-top:32px;font-size:.8rem;color:#6f707b}
footer a{color:#a8a9b4;text-decoration:none}
footer a:hover,footer a:focus-visible{color:#e8e8ec;text-decoration:underline}
footer a+a::before{content:"·";display:inline-block;margin:0 10px;color:#6f707b}
`);

export interface PageContent {
  title: string;
  body: SafeHtml;
  head?: SafeHtml;
}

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
}

export function landingPage(
  providers: readonly ProviderLink[],
  nextPath: string
): PageContent {
  const next = encodeURIComponent(nextPath);
  const links = providers.map((provider) => html`
    <a class="button" href="${GATE_URL_PATH}${provider.id}/start?next=${next}">
      Continue with ${provider.label}
    </a>`);

  const invited = (projectTarget(nextPath)?.invitationToken ?? null) !== null;

  return page(invited ? "You are invited" : "Sign in", html`
    <h1>${invited ? "You are invited" : "Sign in"}</h1>
    <p>${invited ?
      "Sign in or create your account to join the project." :
      "Choose how to enter the studio."}</p>
    <div class="actions">${links}
      <a class="button secondary" href="${GATE_URL_PATH}local?next=${next}">
        Sign in with a JollyPixel account
      </a>
    </div>`);
}

export interface UsernamePageOptions {
  provider: string;
  username: string;
  error?: string;
}

export function usernamePage(
  options: UsernamePageOptions
): PageContent {
  const error = options.error === undefined ?
    html`` :
    html`<p class="error" role="alert">${options.error}</p>`;

  return page("Choose your username", html`
    <h1>Choose your username</h1>
    <p>${options.provider} confirmed who you are. Pick the name other people will see in the studio.</p>
    <form method="post" action="${GATE_URL_PATH}username">
      <label for="username">Username</label>
      <input id="username" name="username" value="${options.username}" required
        minlength="${Username.MIN_LENGTH}" maxlength="${Username.MAX_LENGTH}"
        autocomplete="username" autocapitalize="off" spellcheck="false" autofocus>
      ${error}
      <button class="primary" type="submit">Create my account</button>
    </form>`);
}

export function messagePage(
  title: string,
  message: string,
  nextPath = "/"
): PageContent {
  return page(title, html`
    <h1>${title}</h1>
    <p>${message}</p>
    <div class="actions">
      <a class="button" href="${GATE_URL_PATH}?next=${encodeURIComponent(nextPath)}">Back to sign-in</a>
    </div>`);
}

export function relayPage(
  nextPath: string
): PageContent {
  return page("Signing you in", html`
    <h1>Signing you in</h1>
    <p><a class="button" href="${nextPath}">Continue</a></p>`, html`
  <meta http-equiv="refresh" content="0;url=${nextPath}">`);
}

export function renderPage(
  content: PageContent,
  footerLinks: readonly FooterLink[] = []
): SafeHtml {
  const footer = footerLinks.length === 0 ?
    html`` :
    html`
    <footer>${footerLinks.map((link) => html`<a href="${link.href}">${link.label}</a>`)}</footer>`;

  return html`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${content.title} - JollyPixel</title>${content.head ?? html``}
  <style>${kStyle}</style>
</head>
<body>
  <main>
    <div class="brand">JollyPixel</div>${content.body}${footer}
  </main>
</body>
</html>
`;
}

function page(
  title: string,
  body: SafeHtml,
  head?: SafeHtml
): PageContent {
  return head === undefined ?
    { title, body } :
    { title, body, head };
}
