# VPS with Caddy

This guide runs the studio from a clone of the repository on a Linux VPS, serving a folder of projects (`JOLLY_PROJECTS`) behind Caddy. No package is published: each release is a Git checkout built on the server. [hosting.md](./hosting.md) documents every environment variable and how the server treats a projects folder.

## Repository

- Repository: <https://github.com/JollyPixel/editor>
- Clone URL: `https://github.com/JollyPixel/editor.git`
- Commits on `main`: <https://github.com/JollyPixel/editor/commits/main>

The repository is public, so the VPS clones it over HTTPS without credentials. Deploy a commit of `main`: the Git tags belong to the published packages, not to the studio.

## Layout

```
/opt/jollypixel/
  repo.git/            bare clone, fetched on every deploy
  releases/<commit>/   one worktree per deployed commit, built in place
  current ->           symlink to the running release
  pnpm/                PNPM_HOME, pnpm itself in bin/
  deploy.sh
/etc/jollypixel/studio.env
/var/lib/jollypixel/   home of the jollypixel user
  projects/            JOLLY_PROJECTS, the data to back up
```

The running server serves `packages/studio/dist` of its release, and a build empties that folder first. Building a new release next to the running one keeps the studio up until the restart. Keep the projects folder outside the releases: a relative `JOLLY_PROJECTS` resolves against the studio folder of the checkout, so the next release would start without projects.

## Install

The server needs Node.js 24 (for `node:sqlite`) and the pnpm version of the repository's `packageManager` field, 12.30.1 at the time of writing. Install Node.js 24 from NodeSource or nodejs.org, then create the user and folders, and install pnpm with its standalone installer into `/opt/jollypixel/pnpm`. Corepack is not used: Node.js 25 no longer ships it.

```bash
$ sudo useradd --system --create-home --home-dir /var/lib/jollypixel --shell /usr/sbin/nologin jollypixel
$ sudo mkdir -p /opt/jollypixel/releases /var/lib/jollypixel/projects /etc/jollypixel
$ sudo chown -R jollypixel:jollypixel /opt/jollypixel /var/lib/jollypixel
$ sudo -H -u jollypixel env PNPM_HOME=/opt/jollypixel/pnpm PNPM_VERSION=12.30.1 \
    sh -c "$(curl -fsSL https://get.pnpm.io/install.sh)"
$ sudo -u jollypixel git clone --bare https://github.com/JollyPixel/editor.git /opt/jollypixel/repo.git
```

When `packageManager` moves to a new pnpm version, run the installer line again with that version.

The build installs the workspace's development dependencies and compiles every editor page with Vite. Its memory use has not been measured on a small VPS; with less than 4 GB of RAM, add swap before the first build.

## Deploy script

Save as `/opt/jollypixel/deploy.sh`, owned by `jollypixel` and executable. It takes a branch or a commit, `main` by default:

```sh
#!/bin/sh
set -eu

REF="${1:-main}"
ROOT=/opt/jollypixel
REPO="$ROOT/repo.git"
export PATH="$ROOT/pnpm/bin:$PATH"

git -C "$REPO" fetch --prune origin "+refs/heads/*:refs/heads/*"
SHA=$(git -C "$REPO" rev-parse --verify "$REF^{commit}")
RELEASE="$ROOT/releases/$SHA"

if [ ! -d "$RELEASE" ]; then
  git -C "$REPO" worktree add --detach "$RELEASE" "$SHA"
fi

cd "$RELEASE"
pnpm install --frozen-lockfile
pnpm --filter @jolly-pixel/studio run build:deps
pnpm --filter @jolly-pixel/studio run build:hosted

ln -sfn "$RELEASE" "$ROOT/current.next"
mv -T "$ROOT/current.next" "$ROOT/current"
echo "$SHA is now current."
```

`build:deps` builds every workspace the studio, the asset kinds and the editors depend on; `build:hosted` then compiles the shell, the editor pages and the player into `packages/studio/dist`. The `current` symlink only moves once both succeed. Deploy and restart:

```bash
$ sudo -u jollypixel /opt/jollypixel/deploy.sh
$ sudo systemctl restart jollypixel
```

To deploy a specific commit, pass its hash: `deploy.sh 8c79c0552`.

## Environment

`/etc/jollypixel/studio.env`, readable by root only (`chmod 600`), since it holds the master password:

```ini
HOST=127.0.0.1
PORT=3000
JOLLY_PROJECTS=/var/lib/jollypixel/projects
JOLLY_ALLOWED_HOSTS=studio.example.com
JOLLY_TRUST_PROXY=127.0.0.1,::1
JOLLY_MASTER_PASSWORD=<a long random password>
```

- `HOST=127.0.0.1` keeps port 3000 off the public interface: only Caddy reaches it.
- `JOLLY_TRUST_PROXY` lists the address Caddy connects from. Without it, every user shares Caddy's rate limit and the session cookie is never `Secure`. If Caddy runs in a container, put the container network's address here instead.
- `JOLLY_MASTER_PASSWORD` must be set before the server is reachable: the first account to register becomes the server owner, an admin of every project. See [accounts.md](./accounts.md#master-password).

## systemd

`/etc/systemd/system/jollypixel.service`:

```ini
[Unit]
Description=JollyPixel studio
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=jollypixel
Group=jollypixel
WorkingDirectory=/opt/jollypixel/current/packages/studio
EnvironmentFile=/etc/jollypixel/studio.env
ExecStart=/usr/bin/node node/start.ts
Restart=on-failure
TimeoutStopSec=30

[Install]
WantedBy=multi-user.target
```

Replace `/usr/bin/node` with the output of `which node` if Node.js lives elsewhere. `ExecStart` runs the same file as `pnpm start`, with the variables from `EnvironmentFile` instead of a `.env` in the release. On `SIGTERM` the server drops its connections and closes the back-end. Enable it once:

```bash
$ sudo systemctl daemon-reload
$ sudo systemctl enable --now jollypixel
$ journalctl -u jollypixel -f
```

## Caddy

Add the site to `/etc/caddy/Caddyfile`:

```caddyfile
studio.example.com {
	reverse_proxy 127.0.0.1:3000 {
		stream_close_delay 5m
	}
}
```

```bash
$ sudo systemctl reload caddy
```

- Caddy gets the TLS certificate itself once the domain's DNS record points at the VPS and ports 80 and 443 are open.
- `reverse_proxy` forwards WebSocket upgrades on `/p/<slug>/ws-sync` without extra configuration, and sets the `X-Forwarded-For` and `X-Forwarded-Proto` headers the server reads through `JOLLY_TRUST_PROXY`. It puts no limit on message size, so the 172 MB socket messages that [hosting.md](./hosting.md#hosted-server) asks for pass.
- `stream_close_delay` (Caddy 2.7 or later) keeps open sockets alive for up to 5 minutes when Caddy reloads its configuration, instead of cutting every user's connection on each reload.
- Leave out `encode`: the server already sends the `.br` and `.gz` copies the build writes.

## First project and owner account

The projects page at `/` only signs in: an account registers from a project, and a new projects folder has none. Create the first one from the template of the current release:

```bash
$ sudo -u jollypixel mkdir -p /var/lib/jollypixel/projects/first/.jollypixel
$ cd /opt/jollypixel/current/packages/studio
$ sudo -u jollypixel node --input-type=module \
    -e 'import { STUDIO_PROJECT_FILE } from "./node/projectTemplate.ts"; process.stdout.write(JSON.stringify(STUDIO_PROJECT_FILE, null, 2));' \
    | sudo -u jollypixel tee /var/lib/jollypixel/projects/first/.jollypixel/project.json > /dev/null
```

The server picks the folder up without a restart. Open `https://studio.example.com/p/first/`, register with the master password, and that account owns the server. The project gets its `id` and the seed assets on its first open. From then on, New project, Import…, rename and delete live on the projects page at `/`.

## Rollback and cleanup

To go back, point `current` at an earlier release and restart:

```bash
$ sudo -u jollypixel ln -sfn /opt/jollypixel/releases/<commit> /opt/jollypixel/current
$ sudo systemctl restart jollypixel
```

A rollback works only when no storage format changed between the two commits: the accounts database refuses a schema version it does not know. Read the commits in between before relying on it.

Each release holds its own `node_modules` and build. Remove the old ones through Git, which also forgets the worktree:

```bash
$ sudo -u jollypixel git -C /opt/jollypixel/repo.git worktree remove --force /opt/jollypixel/releases/<commit>
```

## Backups

Back up `/var/lib/jollypixel/projects`: it holds every project and, in its `.jollypixel/`, the accounts. Copy it while the service is stopped, or take each project's archive from `/p/<slug>/api/project/archive` while it runs; a copy taken under load can catch the SQLite WAL files halfway through a write.
