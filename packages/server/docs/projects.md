# Projects

`ProjectHosting` decides which projects a server hosts and where the server
keeps its own state, such as the accounts. The hosted studio picks `single` with
`JOLLY_PROJECT` and `folder` with `JOLLY_PROJECTS`.

## Hosting

### `ProjectHosting.single(root)`

Serves one project at `/`. The server's state shares the project's
`.jollypixel/` folder.

### `ProjectHosting.folder(directory)`

Serves each subfolder holding a `.jollypixel/project.json` at
`/p/<folder name>/`. A folder added while the server runs answers without a
restart. The server's state lives in `<directory>/.jollypixel/`.

### `ProjectHosting.list(state, folder)`

Serves the folders listed in `<state>/projects.json` at `/p/<slug>/`, wherever
they are on disk. Projects created through the API go to `folder`. Its
`registry` is a `ProjectList`, which emits `changed` after each of its writes:

- `add(root)` lists an existing project, under a slug made from its folder name.
- `createAt(root, fill)` creates a project in an empty folder of your choice.

A listed folder without a project file is hidden until the file is back.

## Opening and closing

A project opens on its first request or socket and closes after 10 minutes with
neither. Set `idleMs` to change the delay, or to `null` to keep projects open.

A project that cannot open answers its pages with a 503, and the others keep
running. The server log and the projects page, for the owner and the project's
members, say why:

- It lists an editor or kind package the studio build lacks. The build compiles
  the packages of the studio's own project file.
- Its `project.json` has the same `id` as another project, as in a copied folder.
  Give one of them a new `id`.

Changes made by hand to `.jollypixel/project.json` apply on restart.

## Who sees a project

`GET /api/projects/`, which the projects page shows, answers everyone:

- a visitor sees the projects with `access.listed` set, except invite-only ones
  that take no [guest](./access.md#guests);
- a signed-in account also sees the projects it belongs to or asked to join;
- the [owner](./access.md#owner) sees every project, and the archived ones.

## Renaming

Renaming a project changes its folder and its URL. Its members stay, and links to
the old URL stop working.

## Archiving and deleting

With `folder` hosting, both disconnect whoever is in the project and move it to
`<directory>/.jollypixel/archives/<id>/`, where it takes as much disk as before.

- An archived project stays there until the owner restores or deletes it.
- A deleted one can be restored for 30 days (`ARCHIVE_RETENTION_DAYS`). It is then
  removed for good, with its memberships, share links, invitations and agent
  tokens.
- Restoring brings back the members, settings and history, under another name when
  the old one is taken.

With `list` hosting, deleting only takes the project off the list, nothing can
be archived, and renaming changes the slug but not the folder.

## Export and import

The `.zip` holds the assets and the settings that move with a project: game,
physics, loop, layers, links, kind options, kind filter and description. Roles,
join mode, listing, snapshot delays and audit retention stay with the server.

An import drops the settings of kinds the server lacks, and refuses an archive
whose settings are invalid with 400 `invalid-settings`.
