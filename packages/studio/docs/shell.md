# The shell

The shell is the studio page around the editors. Terms are defined in the
[glossary](../GLOSSARY.md).

## Projects page

`/projects/` exists on a server hosting several projects. It lists the account's
projects, and to everyone those with Listed turned on in Settings › Project ›
General. Joining a listed project is how a newcomer creates an account; one that takes
guests also opens without one. Until the
server has an owner, the page only offers to create that account.

The owner creates, imports, renames, archives and deletes projects there. The
`docs/projects.md` of `@jolly-pixel/server` says what each one keeps.

## Asset browser

- An asset is created once its name is committed, so its kind can build it from
  that name.
- A folder stays until it is deleted, even empty.
- Companions always show under their owner. Deleting the owner offers to delete
  them too.
- When the project already has assets of a companion kind, a new owner can link
  one of them instead of creating its own.
- Duplicate copies an asset once the copy is named, and asks for each companion
  whether to copy it too or share it with the original. Every other reference is
  shared, such as the models of a scene. Tags, history and share links stay with the
  original.

The kind filter offers a kind once the project has an asset of it. Settings ›
Project › General › Editors & kinds hides kinds from it for everyone
(`kindFilter` in the project file).

## Tabs

The open tabs are kept per browser and reopen on the next visit. Opening a fifth
editor tab asks to close the least recently active one. Home, Settings and editor
windows do not count.

### Editor windows

To move an editor to a browser window of its own, drag its tab out of the strip,
use its pop-out button, or press Ctrl+Shift+O (⇧⌘O), which also moves it back. In
the asset browser, Shift with a double click or Enter opens an asset straight in a
window.

- A tab with unsaved changes cannot move.
- Closing the window puts the editor back in its tab. Closing the shell closes its
  windows.
- After a reload the desktop app reopens the windows. A browser blocks them as
  pop-ups, so they come back as tabs.

## Docs tab

The README and `docs/` pages of the packages a script works with, without their
`docs/internals/`. A link to a page outside these packages does nothing.

## Debug tab

Play opens the Debug tab, which lists the game's console calls, engine logs and
uncaught errors. While it is active, Play keeps running the scene it was launched
from.

- A stack frame in a project script links to its source line.
- Past 1,000 rows, the oldest are dropped. Earlier runs stay unless the "Clear the
  debug log on Play" preference is on.
- After "Play with profiler", it also shows live metrics. Record captures them and
  downloads a Chrome trace on Stop.

## Export

- **Web** is the game as a zip. It needs a default scene and a role with
  `studio.$export`. It runs from any static HTTP server, not from `file://`.
- **Project** is the project archive, the asset sources and settings. It is
  unavailable offline.

The Web export holds the scenes and what they reach: dependencies, imported
scripts, and the files beside a model. Turn on Include every asset when a script
loads an asset that no scene uses. A build error cuts the download.
