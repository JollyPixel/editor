# Sign-in

## The `next` path

Every sign-in carries `next`, the page to land on afterwards.

- `next` must be a path on the same site; anything else becomes `/`.
- When it names a project (`/p/<slug>/...`), the sign-in goes through that
  project's route, so its join mode applies. A slug starts with a letter or
  digit, followed by letters, digits, `_`, `.` and `-`.

## Who gets in

- **Someone already linked** to an account signs straight in. If the project
  in `next` refuses them, they stay signed in to the studio and the project
  shows its own refusal.
- **Someone new whose provider reports a verified email** linked to exactly
  one account signs into that account, and the new provider is linked to it
  too. This is how one person uses both GitHub and Google.
- **Anyone else** picks a username, prefilled from the provider's profile.
  The gate creates the account with no usable password, then the project's
  join mode decides: open projects let them in, projects that take requests
  leave them waiting for an admin, invite-only projects refuse them without
  creating anything.
- **Someone new heading to a project that does not exist** gets a "Project
  not found" page, and no account is created.
- **The server owner, and any account that has a password**, never sign in
  through the gate: the studio refuses them, whatever the gate's records say.

If an account linked in the gate no longer exists in the studio, the gate
forgets the link and asks for a username again.

## Invitation links

A project admin creates an invitation link in the studio:
`/p/<slug>/?invitation=<token>`.

- Whoever follows it gets in with the invitation's role, whatever the join
  mode, by any of the paths above.
- The gate reads the token from `next` and passes it to the project with the
  emails the provider verified.
- A link bound to an email works only for a GitHub or Google account that
  vouches for that address.

## Security

- Each sign-in carries a random `state`, a PKCE verifier and, for Google, a
  `nonce`. The gate keeps them in memory, tied to the browser by an
  `HttpOnly` cookie, so restarting it cancels the sign-ins in progress.
- The gate checks the issuer, audience, expiry and nonce of Google's ID token,
  but not its signature: it gets the token straight from Google's token
  endpoint over TLS, as OpenID Connect Core 1.0 (section 3.1.3.7) allows.
- Linking by email trusts the providers' verification: someone who controls a
  verified address at GitHub or Google can enter the account linked to it.
- The username form accepts only requests whose `Origin` is the public URL.
- Pages load scripts, styles and images from the gate only
  (`Content-Security-Policy`).
- The studio's session cookie is `SameSite=Strict`, and a browser does not
  send it on a redirect that started at the provider's site. A signed-in
  person therefore ends on a relay page that moves on to `next` through
  `<meta http-equiv="refresh">`, before any script runs.
