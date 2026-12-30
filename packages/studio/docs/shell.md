# The shell

The shell is the studio page: the header, the tab strip and the page of the
active tab. Terms are defined in the [glossary](../GLOSSARY.md).

## Header

The header holds the project switcher, the tabs, Play, the header actions and
the account.

- The project switcher starts the header when the server hosts several
  projects. It names the open project, and its menu goes to the projects page
  or to another project of the signed-in account. The page title starts with
  the project's slug too. On a single-project server, or offline, it is gone.
- The header actions, between Play and the account, are on every tab: Search
  opens the console, Export the export dialog, Docs the Docs tab, Settings the
  Settings tab, and the chat button toggles the golem chat. Offline, the chat
  button is gone.
- The account ends the header with the avatar and username of the signed-in
  user. It opens Settings › You › Account, which holds Sign out.

In the desktop app a `<jolly-title-bar>` sits above the header, as on the
projects page: it moves the window and holds the app's name, the frame menu,
which lists the app's actions, and the system's window buttons. It takes no
room in a browser.

## Projects page

`/projects/` on a server hosting several projects shows the signed-in
account's projects, and to everyone the listed ones: those whose admins turned
on Listed in Settings › Project › General. Joining a listed project is how a
newcomer creates an account; the project's join mode decides whether it opens
at once or waits for an admin. While the server has no owner, the page offers
only to create the owner account, with the master password when the server
has one.

The server owner sees every project there and manages them:

- New project starts from the studio's project file and seed assets.
- Import… takes a project archive. It restores the assets and the settings, except
  roles, join mode, listing, snapshot delays and audit retention.
- Each project's ⋯ menu renames, archives or deletes it. Renaming changes its URL.
- The Archived list, at the bottom, holds archived projects until the owner
  restores or deletes them, and deleted ones for 30 days. Download gives the
  project archive.

A project that cannot open shows the reason instead of an Open button.

## Home

Home is the fixed first tab. It shows the asset browser in the asset dock and
the root `README.md` rendered as Markdown, or a button to create it when the
project has none. Icons above it open the website and social links set in
Settings › Project › General; links to well-known platforms show their logo.
The buttons beside the README edit it in place, open it in the script editor
and set its text size, as in the [Docs tab](#docs-tab). Home and the Docs tab
each keep their own size per browser.

### Asset browser

The asset browser holds the kind filter, the asset actions, the tree and the
details of the selection. The details start with the asset's preview image
when its kind has one, and list the asset's occupants.

- New asset adds a draft row to name first: the asset is created once the name
  is committed, so its kind can build it from that name. Escape drops the row.
- A folder stays, empty or not, until it is deleted: moving its last asset out
  keeps it. Renaming or deleting one sends one catalog command per asset under
  it, then one per folder.
- Folders start expanded. Tree options, at the end of the asset actions,
  expands or collapses every folder the tree shows. The collapsed folders are
  kept per browser.
- An owner cannot be collapsed, so its companions always show. Deleting it
  offers to delete them too, and the delete dialog names the asset's
  occupants.
- When the project already has assets of a companion kind, naming a new owner
  opens a dialog: create a new companion, the default, or pick an existing
  asset, the ones most used by owners of the same kind first. A picked asset
  is linked instead of creating a companion.

### Kind filter

The button group above the tree. A kind shows only its assets, their
companions, and the folders that lead to them. A folder created while it is
active stays shown until the kind changes. The choice is kept per browser.

It offers a kind once the project has an asset of it, unless the project hides
the kind in Settings › Project › General, where Editors & kinds lists each
editor package with the kinds it opens. An active kind stays offered until
another is picked.

## Tabs

A tab shows the asset name without its kind extension, and the full path on
hover. The open tabs are saved in the browser and reopen on the next visit.

Opening a fifth editor tab asks to close the least recently active one; Home,
Settings and editor windows do not count.

### Editor windows

An editor moves to a browser window of its own from:

- the tab's pop-out button, its context menu, or dragging it 40px away from
  the strip, which opens the window where it is dropped;
- the editor toolbar's window button, or Ctrl+Shift+O (⇧⌘O) in the editor or
  the studio, which also moves it back;
- the asset browser's "Open in new window" item, or Shift with a double click
  or Enter.

The tab stays in the strip with a pinned move-back button and focuses the
window. Closing the window gives the tab a new frame, and closing the shell
closes its windows. A tab with unsaved changes cannot move. The desktop app
reopens the windows after a reload; a browser, which blocks unrequested
pop-ups, docks them as tabs.

## Docs tab

The README and `docs/` pages of the packages a script works with, except their
`docs/internals/`, built into the studio. Each package is a book: the menu shows one book at a time, and its
filter searches page titles across every book. A link to another of these
pages opens it in the tab; a link to any other page does nothing. The buttons
beside the page set its text size, from 80% to 175%, and the percentage between
them resets it. The last page read and the text size are kept per browser. The
`docs open` console command opens it on a page.

## Debug tab

Play adds the Debug tab to the strip and focuses it once the game window
opens. While it is active, Play's current scene stays the one it was launched
from. The tab is not restored after a reload.

It lists what the game window reports: console calls, engine log entries and
uncaught errors, each run starting with the scene it played. Identical
messages in a row merge into one counted row; past 1,000 rows, the oldest are
dropped. A frame in a project script links to that script at its source line.
The log keeps earlier runs unless the "Clear the debug log on Play" preference
is on, and the tab shows a failed marker while its log holds an error. When
the Adaptive frame rate halves the rate during Play, the tab shows a warning
once.

After "Play with profiler", a profiler card above the log shows the game's
live metrics. Record captures them, with the game's render passes and long
frames, until Stop, then downloads a Chrome trace.

## Export

The export dialog's tiles are the export targets:

- Web, the game export, for a role with `studio.$export` once the project has
  a default scene. It builds every scene and the assets they reach: their
  dependencies, the scripts a script imports, and the files in a model's
  folder and its subfolders except scripts. Include every asset adds every
  asset whose kind has a build, for scripts that load an asset no scene uses.
  A build error cuts the download. The game runs from any static HTTP server,
  not from `file://`.
- Desktop and Android, disabled until they are built.
- Project, the project archive, disabled offline.

A target the project cannot export yet, such as Web without a default scene,
says why and links to the setting. The dialog reopens on the last target and
asset choice picked in this browser, and renames the download when the file
name field is filled. Export closes it and shows a loading notification until
the download starts or fails.

## Settings › Project › Access

The permissions a role is offered: the project rights (assets, share links,
export, settings, audit), then one row per kind with its capabilities folded
under it. A row shows the right the role's rules give by first match; a kind
whose capabilities differ shows Mixed. Setting a row puts its own exact rules
at the top of the list; setting a kind also drops the kind's other rules, so
its capabilities follow it. An editor enables a feature only when the role can
write every event of its capability.
