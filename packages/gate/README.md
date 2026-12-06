Sign-in portal that lets people into a studio with their GitHub or Google account

## 📌 About

The gate is a small server that runs next to a hosted studio, behind the same
reverse proxy. It shows the sign-in page, sends people to GitHub or Google,
and once the provider has confirmed who they are, opens their studio session
through the server's [trusted sign-in](../server/README.md#trusted-sign-in)
route. The studio itself never talks to a provider.

Local accounts keep working: the sign-in page links to the studio's own
username and password form.

This workspace-private package is never published or built. It runs its
TypeScript directly; Node strips the types at run time.

## 💃 Getting Started

The studio needs `JOLLY_TRUSTED_SIGN_IN_SECRET`, and a `JOLLY_TRUST_PROXY`
that includes the gate's address so session cookies are `Secure` over https.
Start the gate with the same secret:

```bash
$ JOLLY_GATE_PUBLIC_URL=https://studio.example.com \
  JOLLY_TRUSTED_SIGN_IN_SECRET=<the studio's secret> \
  JOLLY_GATE_GITHUB_CLIENT_ID=<id> JOLLY_GATE_GITHUB_CLIENT_SECRET=<secret> \
  pnpm --filter @jolly-pixel/gate start
```

`pnpm start` also reads a `.env` file in the workspace folder when there is
one.

## ⚙️ Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `JOLLY_GATE_PUBLIC_URL` | required | origin browsers reach the studio at; the provider callbacks live under it |
| `JOLLY_TRUSTED_SIGN_IN_SECRET` | required | the studio's trusted sign-in secret, 32 characters or more |
| `JOLLY_GATE_STUDIO_URL` | `http://127.0.0.1:3000/` | where the gate reaches the studio |
| `JOLLY_GATE_HOST`, `JOLLY_GATE_PORT` | `127.0.0.1`, `3100` | where the gate listens |
| `JOLLY_GATE_DATABASE` | `gate/identities.db` | identity database, relative to the working folder |
| `JOLLY_GATE_TRUST_PROXY` | `false` | proxies trusted for the client address (`X-Forwarded-For`): `true`, or a comma-separated list of addresses; set it behind the reverse proxy, or every visitor shares the proxy's request budget |
| `JOLLY_GATE_GITHUB_CLIENT_ID`, `JOLLY_GATE_GITHUB_CLIENT_SECRET` | none | GitHub OAuth app; both or neither |
| `JOLLY_GATE_GOOGLE_CLIENT_ID`, `JOLLY_GATE_GOOGLE_CLIENT_SECRET` | none | Google OAuth client; both or neither |
| `JOLLY_GATE_TERMS_URL`, `JOLLY_GATE_PRIVACY_URL` | none | terms of use and privacy policy, linked at the bottom of every page; a path on the public origin (`/legal/terms.pdf`) or an http(s) URL |

A provider appears on the sign-in page only when both of its variables are
set.

### Registering the providers

- **GitHub**: create an OAuth app (Settings > Developer settings > OAuth Apps)
  with `<public URL>/_gate/github/callback` as its authorization callback URL.
  The gate asks for the `read:user` and `user:email` scopes.
- **Google**: in the Google Cloud console, create an OAuth client of type
  "Web application" with `<public URL>/_gate/google/callback` as an
  authorized redirect URI. The gate asks for `openid email profile`.

## 🌐 Routes

Every route lives under `/_gate/`.

| Route | What it does |
| --- | --- |
| `GET /_gate/?next=<path>` | the sign-in page |
| `GET /_gate/local?next=<path>` | sets the `jolly_gate=local` cookie for 15 minutes and sends the browser to `next`, the studio's own sign-in |
| `GET /_gate/<provider>/start?next=<path>` | sends the browser to the provider |
| `GET /_gate/<provider>/callback` | where the provider sends the browser back |
| `POST /_gate/username` | creates the account under the username a first-time visitor picked |

`next` must be a path on the same site; anything else becomes `/`. When it
names a project (`/p/<slug>/...`), the sign-in goes through that project's
route, so its join mode applies.

### Reverse proxy

The proxy sends `/_gate/*` to the gate, and a page navigation without a
studio session cookie or the `jolly_gate` cookie to
`/_gate/?next=<the requested path>`. Everything else goes to the studio,
which checks sessions and tokens itself. The proxy must also refuse
`/api/accounts/trusted` and `/p/*/api/accounts/trusted` from outside.

## 👥 Who gets in

- **Someone already linked** to an account signs straight in. The gate ends
  on a short page that moves the browser on to `next`: the studio's session
  cookie is `SameSite=Strict`, and a browser does not send it on a redirect
  that started at the provider's site.
- **Someone new whose provider reports a verified email** that is linked to
  exactly one account signs into that account, and the new provider is linked
  to it too. This is how one person uses both GitHub and Google.
- **Anyone else** picks a username, prefilled from the provider's profile.
  The gate creates the account with no usable password, then the project's
  join mode decides: open projects let them in, projects that take requests
  leave them waiting for an admin, and invite-only projects refuse them
  without creating anything.
- **Someone with an invitation link** (`/p/<slug>/?invitation=<token>`,
  created by a project admin in the studio) gets in whatever the join mode,
  with the invitation's role, by any of the paths above. The gate reads the
  token from `next` and passes it to the project with the verified emails of
  the provider. A link bound to an email works only for a GitHub or Google
  account that vouches for that address.
- **Someone new heading to a project that does not exist** gets a "Project
  not found" page, and no account is created.
- **The server owner** never signs in through the gate.

If an account linked in the gate no longer exists in the studio, the gate
forgets the link and asks for a username again.

## 🔒 Security notes

- Each sign-in carries a random `state`, a PKCE verifier and, for Google, a
  `nonce`, kept in the gate's memory and tied to the browser by an `HttpOnly`
  cookie. Restarting the gate cancels the sign-ins in progress.
- The gate reads Google's ID token without checking its signature: it gets
  the token straight from Google's token endpoint over TLS, which the OpenID
  Connect specification allows (Core 1.0, section 3.1.3.7). It checks the
  issuer, the audience, the expiry and the nonce.
- Linking by email trusts the providers' verification. Someone who controls
  a verified address at GitHub or Google can enter the account linked to that
  address.
- The username form accepts only requests whose `Origin` is the public URL.
- Each client address may send 60 requests a minute to each route;
  past that, the gate answers 429 with `Retry-After`. Behind a reverse proxy,
  this needs `JOLLY_GATE_TRUST_PROXY`.
- The identity database holds provider ids, account ids, usernames and
  verified emails, and is created readable by its owner only.

## ✨ Contributors guide

Read the [contributing guide][contributing] before submitting a change.

Run these commands from the monorepo root:

```bash
$ pnpm --filter @jolly-pixel/gate test
$ pnpm --filter @jolly-pixel/gate lint
```

The specs run a real studio back-end from `@jolly-pixel/server/testing` and
stand-in GitHub and Google servers that check the client secret, the
redirect URI and the PKCE verifier.

> [!CAUTION]
> Include tests when adding a feature or fixing a bug.

## 📃 License

MIT

<!-- Reference-style links -->

[contributing]: ../../CONTRIBUTING.md
