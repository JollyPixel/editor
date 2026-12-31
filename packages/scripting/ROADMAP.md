# @jolly-pixel/scripting: ROADMAP

Isolating the code of a project from the studio that runs it. Nothing below is
decided: each subject needs a design discussion before it is built.

## The problem

Scripts and shaders run in the studio's origin. A member who writes one acts with
the session of whoever plays the game or opens the editor that runs it. For the
server owner, that session reaches every project.

The goal: the code of a project can read the game it belongs to, and nothing else
on the server.

## Status

- **Limiting the damage: done** (2026-12-31). The studio asks for the password
  again before giving rights or deleting an account or a project, and the
  server's access documentation says what the right to edit scripts means.

What a script can still do with someone's session:

- read and edit every asset that person can, in all their projects;
- change the settings other than the access rules, create share links, remove
  members, and rename, archive or import projects;
- show a fake password prompt, or read the real one, since both share its page.

Only isolation fixes these.

## Isolate Play

- [ ] Serve `/play/` with `Content-Security-Policy: sandbox allow-scripts
      allow-pointer-lock`, without `allow-same-origin`. The page then has no
      cookie, no storage and no access to the studio's DOM.
- [ ] Replace the cookie with a play ticket: the studio asks for a short-lived
      one, valid for the `/api/game/*` reads of one project, and the play page
      sends it with each request.
- [ ] Answer CORS for the `null` origin on `/api/game/*` and the player's files,
      without credentials.
- [ ] Match the window instead of `location.origin` on both sides of the
      `postMessage` link between the studio and the game.

To check first, in a sandboxed page: `window.opener`, module and blob imports,
WebGPU, audio, fullscreen and gamepads.

Where to look: `server/src/game/node/PlayPage.ts`, `game/src/player/index.ts`,
`game/src/window/`, `game/src/offline/`, `studio/src/play/StudioPlay.ts`.

## Isolate the previews in the editors

`@EditorPreview` behaviors and shader previews run inside editor pages, which hold
a live socket, so a response header cannot help.

- [ ] Turn "Preview scripts" off by default, and ask once per project before
      running scripts that others wrote.
- [ ] Move the preview to a sandboxed iframe. This is the costly part: behaviors
      share the scene of the viewport today.

Where to look: `src/script/loadScript.ts`, `editors/scene/src/preferences.ts`,
`editors/script/src/sceneComponents/SceneScripts.ts`,
`studio/src/tabs/EditorFrames.ts`, `studio/src/preview/PreviewFrame.ts`.

## Open questions

- **Sandbox header or separate domain for Play?** The header keeps one domain and
  is the current preference. A second domain isolates better, but every host then
  needs two names.
- **Offline Play** needs a service worker, which a sandboxed page cannot use.
  Leaving it unsandboxed keeps it on the studio's origin, with its cookie.
- **Saves:** do games need `localStorage` in Play? A sandboxed page has none.
- **Trust prompt:** once per project, or again whenever a script changes?
