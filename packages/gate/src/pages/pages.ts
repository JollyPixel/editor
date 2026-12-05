// Import Node.js Dependencies
import { readFileSync } from "node:fs";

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
const kLogoBytes = readFileSync(new URL("logo.png", import.meta.url));
const kLogo = `data:image/png;base64,${kLogoBytes.toString("base64")}`;
const kProviderMarks = new Set(["github", "google", "steam"]);
const kStyle = new SafeHtml(`
*,*::before,*::after{box-sizing:border-box}
html{min-height:100%;background:#17181c;color-scheme:dark}
body{min-height:100vh;margin:0;display:grid;place-items:center;padding:24px;
font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
color:#f3f1ea;background-color:#17181c;
background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),
linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px),
radial-gradient(60% 55% at 50% 42%,#2a2c33 0,#17181c 70%);
background-size:48px 48px,48px 48px,100% 100%;background-position:center;
-webkit-font-smoothing:antialiased}
main{width:100%;max-width:560px;text-align:center}
.logo{display:block;width:clamp(76px,16vmin,112px);height:auto;margin:0 auto;
filter:drop-shadow(0 18px 28px rgba(0,0,0,.45));animation:float 6s ease-in-out infinite}
.tag{display:inline-flex;align-items:center;gap:10px;margin:clamp(18px,4vmin,30px) 0 0;
padding:7px 14px;border:1px solid rgba(255,255,255,.14);border-radius:999px;
background:rgba(255,255,255,.04);font-size:.78rem;font-weight:600;letter-spacing:.14em;
text-transform:uppercase;color:#c9c6bb}
.dots{display:inline-flex;gap:5px}
.dots i{width:7px;height:7px;border-radius:50%;animation:pulse 1.5s ease-in-out infinite}
.dots i:nth-child(1){background:#3b78d8}
.dots i:nth-child(2){background:#e0461f;animation-delay:.2s}
.dots i:nth-child(3){background:#7cc242;animation-delay:.4s}
h1{margin:clamp(14px,3vmin,20px) 0 0;font-size:clamp(1.8rem,6vmin,2.8rem);line-height:1.08;
font-weight:800;letter-spacing:-.02em;text-wrap:balance}
p{margin:clamp(12px,2.4vmin,18px) auto 0;max-width:30em;font-size:clamp(1rem,2.6vmin,1.14rem);
line-height:1.6;color:#b4b1a6;text-wrap:pretty}
.providers,form{display:grid;gap:10px;max-width:340px;margin:clamp(20px,4vmin,30px) auto 0}
.provider,button{display:flex;align-items:center;gap:12px;width:100%;padding:12px 16px;
border:1px solid rgba(255,255,255,.16);border-radius:12px;background:rgba(255,255,255,.05);
color:#f3f1ea;text-decoration:none;font:inherit;font-size:.98rem;font-weight:600;
text-align:left;cursor:pointer}
.provider.plain,button{justify-content:center;text-align:center}
.provider:hover,.provider:focus-visible,button:hover,button:focus-visible{
background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.28);outline:none}
.mark{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:50%;
font-size:.8rem;font-weight:800;color:#17181c;background:#c9c6bb}
.mark.github{background:#3b78d8}.mark.google{background:#7cc242}.mark.local{background:#e0461f}
.or{display:flex;align-items:center;gap:12px;margin:6px 0;font-size:.72rem;letter-spacing:.14em;
text-transform:uppercase;color:#77756d}
.or::before,.or::after{content:"";flex:1;height:1px;background:rgba(255,255,255,.1)}
.note{font-size:.88rem;color:#8d8a80;margin-top:clamp(16px,3vmin,22px)}
label{font-size:.9rem;color:#c9c6bb;text-align:center}
input{width:100%;padding:12px 14px;border:1px solid rgba(255,255,255,.16);border-radius:12px;
background:rgba(0,0,0,.25);color:#f3f1ea;font:inherit;text-align:left}
input:focus{border-color:rgba(255,255,255,.4);outline:none}
button{margin-top:4px;background:#e0461f;border-color:#e0461f}
button:hover,button:focus-visible{background:#f0572f;border-color:#f0572f}
.error{margin:0;color:#ff9b85;font-size:.9rem}
footer{margin-top:clamp(26px,5vmin,40px);font-size:.82rem;color:#77756d;letter-spacing:.04em}
footer::before{content:"JollyPixel"}
footer a{color:#9a978c;text-decoration:none}
footer a::before{content:"·";display:inline-block;margin:0 8px;color:#77756d}
footer a:hover,footer a:focus-visible{color:#f3f1ea;text-decoration:underline;outline:none}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
@keyframes pulse{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.logo,.dots i{animation:none}.dots i{opacity:1}}
@media (max-height:700px){.logo{width:64px}.tag{margin-top:12px}.providers,form{margin-top:16px}
footer{margin-top:16px}}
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
      <a class="provider" href="${GATE_URL_PATH}${provider.id}/start?next=${next}">
        ${mark(provider)}Continue with ${provider.label}
      </a>`);
  const separator = providers.length === 0 ? html`` : html`
      <div class="or" aria-hidden="true">or</div>`;
  const invited = (projectTarget(nextPath)?.invitationToken ?? null) !== null;
  const note = invited ? html`` : html`
    <p class="note">Received an invitation? Open the link it contains to join your project.</p>`;

  return page(invited ? "You are invited" : "Sign in", html`
    <h1>${invited ? "You are invited" : "Welcome to JollyPixel"}</h1>
    <p>${invited ?
      "Sign in or create your account to join the project." :
      "Sign in to open the studio and your projects."}</p>
    <nav class="providers" aria-label="Sign-in methods">${links}${separator}
      <a class="provider" href="${GATE_URL_PATH}local?next=${next}">
        <span class="mark local" aria-hidden="true">J</span>Sign in with a JollyPixel account
      </a>
    </nav>${note}`);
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
      <button type="submit">Create my account</button>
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
    <nav class="providers">
      <a class="provider plain" href="${GATE_URL_PATH}?next=${encodeURIComponent(nextPath)}">
        Back to sign-in
      </a>
    </nav>`);
}

export function relayPage(
  nextPath: string
): PageContent {
  return page("Signing you in", html`
    <h1>Signing you in</h1>
    <nav class="providers">
      <a class="provider plain" href="${nextPath}">Continue</a>
    </nav>`, html`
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
    <img class="logo" alt="JollyPixel" width="252" height="252" src="${kLogo}">
    <div class="tag">
      <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>Studio
    </div>${content.body}${footer}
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

function mark(
  provider: ProviderLink
): SafeHtml {
  const tone = kProviderMarks.has(provider.id) ? provider.id : "";

  return html`<span class="mark ${tone}" aria-hidden="true">${provider.label.charAt(0)}</span>`;
}
