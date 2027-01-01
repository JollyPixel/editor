# VPS

Runs the studio on a Linux VPS with systemd and Caddy, from a clone of the
repository. [Hosting](./hosting.md) documents the environment variables.

The JollyPixel server uses the same layout, set up with Ansible by the `runner`
and `caddy` roles of [JollyPixel/infra](https://github.com/JollyPixel/infra).

## Layout

```
/opt/jollypixel/             owned by jollypixel-build
  repo.git/                  bare clone
  releases/<commit>/         one built worktree per commit, the last two kept
  current ->                 the running release
  pnpm/                      the pnpm version the repository asks for
  home/                      caches of the build
  build.sh
/usr/local/sbin/jollypixel-deploy
/etc/jollypixel/jollypixel.env
/var/lib/jollypixel/         owned by jollypixel
  projects/                  JOLLY_PROJECTS, the data to back up
```

`jollypixel-build` builds the code and `jollypixel` runs it, so the server cannot
rewrite its own code.

## Install

Install Git and Node.js 24 or later, system-wide, then create the accounts and
folders:

```bash
$ sudo useradd --system --no-create-home --home-dir /opt/jollypixel/home --shell /usr/sbin/nologin jollypixel-build
$ sudo useradd --system --no-create-home --home-dir /var/lib/jollypixel --shell /usr/sbin/nologin jollypixel
$ sudo install -d -o jollypixel-build -g jollypixel-build /opt/jollypixel /opt/jollypixel/releases
$ sudo install -d -o jollypixel-build -g jollypixel-build -m 700 /opt/jollypixel/home
$ sudo install -d -o jollypixel -g jollypixel -m 750 /var/lib/jollypixel /var/lib/jollypixel/projects
$ sudo install -d /etc/jollypixel
```

On a small VPS, add 2 GB of swap: the build runs beside the server.

## Environment

`/etc/jollypixel/jollypixel.env`, owned by root with `chmod 600`:

```ini
HOST=127.0.0.1
PORT=3000
JOLLY_PROJECTS=/var/lib/jollypixel/projects
JOLLY_ALLOWED_HOSTS=studio.example.com
JOLLY_TRUST_PROXY=127.0.0.1,::1
JOLLY_MASTER_PASSWORD=<a long random password>
```

## Service

`/etc/systemd/system/jollypixel.service`, with the output of `which node` in
`ExecStart`:

```ini
[Unit]
Description=JollyPixel studio
After=network-online.target
Wants=network-online.target
ConditionPathExists=/opt/jollypixel/current/packages/studio

[Service]
Type=simple
User=jollypixel
Group=jollypixel
WorkingDirectory=/opt/jollypixel/current/packages/studio
EnvironmentFile=/etc/jollypixel/jollypixel.env
Environment=NODE_ENV=production
ExecStart=/usr/bin/node node/start.ts
Restart=on-failure
RestartSec=5s
TimeoutStopSec=30

NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true
ReadWritePaths=/var/lib/jollypixel

[Install]
WantedBy=multi-user.target
```

```bash
$ sudo systemctl daemon-reload
$ sudo systemctl enable jollypixel
```

The server can write to `/var/lib/jollypixel` only. The first deployment starts
it.

## Deploy

`/opt/jollypixel/build.sh`, owned by `root:jollypixel-build` with `chmod 750`,
builds a branch or a commit, `main` by default:

```sh
#!/bin/sh
set -eu

REF="${1:-main}"
ROOT=/opt/jollypixel
REPO="$ROOT/repo.git"
export CI=true HOME="$ROOT/home" PNPM_HOME="$ROOT/pnpm" PATH="$ROOT/pnpm/bin:$PATH"

cd "$ROOT"
[ -d "$REPO" ] || git clone --bare https://github.com/JollyPixel/editor.git "$REPO"
git -C "$REPO" fetch --prune origin "+refs/heads/*:refs/heads/*"
SHA=$(git -C "$REPO" rev-parse --verify "$REF^{commit}")
RELEASE="$ROOT/releases/$SHA"

if [ ! -f "$RELEASE/.built" ]; then
  rm -rf "$RELEASE"
  git -C "$REPO" worktree prune
  git -C "$REPO" worktree add --detach "$RELEASE" "$SHA"
  cd "$RELEASE"
  npm install --global --prefix "$ROOT/pnpm" \
    "$(node -p "require('./package.json').packageManager.split('+')[0]")"
  pnpm install --frozen-lockfile
  pnpm --filter @jolly-pixel/studio run build:deps
  pnpm --filter @jolly-pixel/studio run build:hosted
  touch .built
fi

touch "$RELEASE"
ln -sfn "$RELEASE" "$ROOT/current.next"
mv -T "$ROOT/current.next" "$ROOT/current"
echo "$SHA is now current."

ls -1dt "$ROOT"/releases/*/ | tail -n +3 | while read -r OLD; do
  git -C "$REPO" worktree remove --force "$OLD"
done
```

`/usr/local/sbin/jollypixel-deploy`, owned by root with `chmod 750`, builds, then
restarts the server if the release changed:

```sh
#!/bin/sh
set -eu

CURRENT=/opt/jollypixel/current

exec 9>/run/jollypixel-deploy.lock
flock -n 9 || { echo "A deployment is already running." >&2; exit 1; }

BEFORE=$(readlink "$CURRENT" || true)
runuser -u jollypixel-build -- /opt/jollypixel/build.sh "$@"

if [ "$(readlink "$CURRENT")" != "$BEFORE" ] || ! systemctl is-active --quiet jollypixel; then
  systemctl restart jollypixel
fi
```

Run it for the first deployment and for each update:

```bash
$ sudo jollypixel-deploy
$ journalctl -u jollypixel -f
```

- The running release stays up during the build, and stays current when the build
  fails.
- To deploy something else, pass a branch or a commit:
  `sudo jollypixel-deploy 8c79c0552`. The Git tags belong to the published
  packages, not to the studio.
- To roll back, pass the previous commit, from `ls -1t /opt/jollypixel/releases`. It
  is already built, so only the restart takes time.

> [!WARNING]
> A server refuses to start on an accounts database written with another schema
> version, and does not migrate it. Before an update or a rollback, back up the
> projects folder and check whether `SCHEMA_VERSION` changed in
> `packages/accounts/src/store/schema.ts`.

## Logs

`journalctl -u jollypixel -o cat` prints the JSON lines of the server. To send them
to Grafana Loki, either:

- run Grafana Alloy on the VPS, with a `loki.source.journal` component that matches
  `_SYSTEMD_UNIT=jollypixel.service`. It needs no setting of the server, and also
  collects what a crash prints.
- or set a [log transport](./logging.md). Install its package outside
  `/opt/jollypixel/releases`, which each deployment replaces, and give its absolute
  path.

## Caddy

Point the domain's DNS record at the VPS, open port 443, and port 80 for the
redirect to HTTPS, then add the site to `/etc/caddy/Caddyfile`:

```caddyfile
studio.example.com {
	@trusted path /api/accounts/trusted /api/accounts/trusted/* /p/*/api/accounts/trusted /p/*/api/accounts/trusted/*
	respond @trusted 404

	reverse_proxy 127.0.0.1:3000 {
		stream_close_delay 5m
	}
}
```

```bash
$ sudo systemctl reload caddy
```

- `@trusted` keeps the [trusted sign-in](./trusted-sign-in.md) route away from the
  outside.
- `stream_close_delay` needs Caddy 2.7. It keeps sockets open for 5 minutes when
  Caddy reloads, instead of disconnecting everyone.
- Leave out `encode`: the server compresses its own files.

Then open `https://studio.example.com/` and create the owner account with the
master password.

## GitHub and Google sign-in

`@jolly-pixel/gate` runs from the same release, as a second service. Its
`docs/hosting.md` covers the variables, the provider apps and the proxy routes.

- Add `pnpm --filter @jolly-pixel/gate run build` to `build.sh`, and
  `jollypixel-gate` to the services `jollypixel-deploy` restarts.
- Copy the service as `jollypixel-gate.service`, with its own `jollypixel-gate`
  account, `/etc/jollypixel/jollypixel-gate.env` and `/var/lib/jollypixel-gate`.
  It runs `node src/start.ts` in `packages/gate`.
- Set `JOLLY_GATE_DATABASE` to `/var/lib/jollypixel-gate/identities.db`: the
  service can write nowhere else.
- Give both services the same `JOLLY_TRUSTED_SIGN_IN_SECRET`.

## Backups

Back up `/var/lib/jollypixel/projects` as described in
[backups](./hosting.md#backups).
