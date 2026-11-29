# Desktop app

What remains of the desktop app plan: signing in to the local server without
the studio's dialog. `packages/desktop/README.md` describes what the app
already does.

## Signing in to the local server

Today the first local project page asks to register through `SignInDialog`,
and the server runs without a master password: until someone registers,
anything that reaches the loopback port can claim the server, and every
start logs the `JOLLY_MASTER_PASSWORD` warning. The app owns this server, so
it creates the owner itself and signs its windows in.

- The server process opens the accounts with a random master password minted
  on each start and never shown. Registering the first account over HTTP is
  then impossible, only the app creates the owner, and the warning is gone.
- The server reports to main whether an owner exists. Until one does, the
  Connections window asks for a username and a password (typed twice) before
  it lets the user open the local server. Main hands them to the server
  process, which creates the owner in process. Existing installs keep the
  owner they registered.
- On each start the server process opens a session for the owner and sends
  the cookie to main, which sets it on `persist:local` before any local
  window loads. Only the app's windows get it: a page in the user's browser
  can reach the loopback port too, so the server never trusts a request
  because it comes from this machine.
- The owner already gets the admin role on every project without a
  membership, so a project created from the studio or the Server window
  needs nothing more.
- The password the user chose works from a plain browser on the loopback
  port, and in the studio's dialog when the session expires or after Sign
  out.
- `@jolly-pixel/accounts` gains creating the owner and opening a session for
  an account without a password, which needs a changeset.

## Tests

- In accounts: creating the owner refuses a second one, and an opened
  session signs its account in.
- The desktop smoke test creates the owner from the Connections window
  instead of registering in the studio, and opens a project with no dialog.

## Steps

1. The accounts owner and session calls, then the desktop's master password,
   first-run form and session cookie.

This changes accounts, which is published and needs a changeset, plus the
private server and desktop.

## Out of scope

Auto-update, code signing and notarization, `jollypixel://` deep links, a
tray icon, exposing the local server on the network, and live preference
pushes between servers.
