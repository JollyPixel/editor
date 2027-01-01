# People

Working with other people and agents in the studio. The owner, roles, join modes,
invitations, share links and tokens are explained in `docs/access.md` of
`@jolly-pixel/server`. Offline, there are no accounts.

## Where to manage access

- Users pane on Home, by context menu: change a role, remove an account, approve or
  deny an access request. Denying one frees its username. The `/users` console
  commands do the same, and `/users invite` adds a member by username.
- Settings › Project › General: default role, join mode, and whether the projects
  page lists the project or it takes guests.
- Settings › Project › Invitations: invitation links and access requests. It acts at
  once, outside the save bar.
- Settings › Project › Access: what each role may do. Setting a kind replaces the
  rules of its capabilities. A kind whose capabilities differ shows Mixed.
- Share dialog of an asset: view-only links, which Settings › You › Access keys can
  also copy and revoke.

The studio asks for your password before most of these changes.

Only the owner sees "Delete account" (`/users delete`) and can transfer the server
(`/users transfer`).

## Guests

With Guests on in Settings › Project › General, whoever opens the project's URL
without an account enters as a guest, under a random name such as Guest25050. They
open every asset view-only and play the game. Sign in, in their header, lets them use
or create an account. Members sign in from there too.

Members see them under Guests in the Users pane, collapsed until opened. A guest has
no Users pane.

## Choosing who you see

The people button in the header picks whose cursors, cameras, selections and avatars
you see: Everyone, Members (agents included, without guests and share-link visitors)
or Only me. It follows your account and changes nothing for the others.

Edits, locks, the Users pane, "Watching you" and the warning before deleting an asset
someone has open always show.

## Following someone

From the context menu of a person or agent in the Users pane:

- **Opened editors…** lists their editors. Assets you cannot open are counted, not
  named.
- **Join active editor** goes to their view once.
- **In-eye** follows them until you press Escape. It also starts from their avatar
  in an editor.

In-eye follows their tabs and pages, and in the 3D editors their camera, pointer,
tool and selection. Pixel Art and the texture canvas in Voxel Map follow their
pan and zoom. Voxel Map also follows scrolling in the Blocks and Materials
lists by keeping the same block in the top row when space allows. Press Escape
to return to your own view.

While watching, your editors take no input, but the chat and the Users
pane still work. The people you watch see it and can stop you. You cannot watch
someone who is watching you.

## Agents

An agent token lets an AI agent on your machine (Claude Code, Codex, Cursor…) join
through `@jolly-pixel/golem`.

1. Create a token in Settings › You › Access keys.
2. Copy the `claude mcp add` line before closing the panel: the token appears once.
3. In a browser, replace `<checkout>` with the path of your clone of this
   repository. The line from the desktop app needs no clone and no Node.js.

The audit names an agent's edits after both of you, "Golem (Alice)". Disconnecting
it keeps the token working; revoking the token ends it for good.

The golem chat, in the header or with `/golem <message>` in the console, is one
conversation shared by every signed-in person and agent. Read-only roles cannot
write in it, and share-link guests do not see it. The server keeps the last 200
messages in memory, so a restart empties it.

## Audit

Settings › Audit lists edits, asset and settings changes and, for admins, account
activity.

- One person's edits to one asset less than 5 minutes apart make one row. Open
  before and Open after show the asset at both ends, including what others changed
  in between.
- Export CSV downloads every row the filters match.
- Rows stay forever by default, but the versions they open go after 30 days. Change
  both in Settings › Project › Storage › Audit retention, where 0 keeps them. Tags
  people named are never deleted.
