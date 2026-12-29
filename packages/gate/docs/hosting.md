# Hosting

The gate and the studio run behind the same reverse proxy. The studio needs
`JOLLY_TRUSTED_SIGN_IN_SECRET` and a `JOLLY_TRUST_PROXY` that includes the
gate's address, so its session cookies are `Secure` over https.

## Environment variables

Required:

- `JOLLY_GATE_PUBLIC_URL`: the origin browsers reach the studio at. The
  provider callbacks live under it.
- `JOLLY_TRUSTED_SIGN_IN_SECRET`: the studio's trusted sign-in secret, 32
  characters or more.

Optional:

- `JOLLY_GATE_STUDIO_URL`: where the gate reaches the studio,
  `http://127.0.0.1:3000/` by default.
- `JOLLY_GATE_HOST` and `JOLLY_GATE_PORT`: where the gate listens,
  `127.0.0.1:3100` by default.
- `JOLLY_GATE_DATABASE`: the identity database, relative to the working
  folder, `gate/identities.db` by default.
- `JOLLY_GATE_TRUST_PROXY`: see [Request limit](#request-limit).
- `JOLLY_GATE_GITHUB_CLIENT_ID` and `JOLLY_GATE_GITHUB_CLIENT_SECRET`: the
  GitHub OAuth app.
- `JOLLY_GATE_GOOGLE_CLIENT_ID` and `JOLLY_GATE_GOOGLE_CLIENT_SECRET`: the
  Google OAuth client.
- `JOLLY_GATE_TERMS_URL` and `JOLLY_GATE_PRIVACY_URL`: the terms of use and
  privacy policy, linked at the bottom of every page. A path on the public
  origin (`/legal/terms.pdf`) or an http(s) URL.

Set both variables of a provider or neither. A provider appears on the
sign-in page only when both are set.

## Providers

- **GitHub**: create an OAuth app (Settings > Developer settings > OAuth Apps)
  with `<public URL>/_gate/github/callback` as its authorization callback URL.
  The gate asks for the `read:user` and `user:email` scopes.
- **Google**: in the Google Cloud console, create an OAuth client of type
  "Web application" with `<public URL>/_gate/google/callback` as an
  authorized redirect URI. The gate asks for `openid email profile`.

## Reverse proxy

- Send `/_gate/*` to the gate.
- Send a page navigation that carries neither a studio session cookie nor the
  `jolly_gate` cookie to `/_gate/?next=<the requested path>`.
- Send everything else to the studio, which checks sessions and tokens
  itself.
- Refuse `/api/accounts/trusted` and `/p/*/api/accounts/trusted` from outside.

The sign-in page's local account link goes through `/_gate/local`, which sets
`jolly_gate=local` for 15 minutes so the proxy lets the browser reach the
studio's own form.

## Request limit

Each client address may send 60 requests a minute to each route. Past that,
the gate answers 429 with `Retry-After`.

Behind the reverse proxy, set `JOLLY_GATE_TRUST_PROXY` so the gate reads the
client address from `X-Forwarded-For`; without it, every visitor shares the
proxy's budget. It takes `true` or a comma-separated list of addresses.
Prefer the proxy's addresses: with `true`, a visitor who sends their own
`X-Forwarded-For` escapes the limit.

## Identity database

The database holds provider ids, account ids, usernames and verified emails.
The gate creates it readable by its owner only.

It runs in WAL mode: a power loss can drop the latest sign-in links, and a
backup taken while the gate runs must include `identities.db-wal`.
