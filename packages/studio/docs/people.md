# People

The Users pane, share links, agents, the golem chat and the audit. Accounts,
roles, invitations and what each grants are documented by `@jolly-pixel/server`
(`docs/access.md`). Offline, there are no accounts.

## Joining a project

An account that opens a project it does not belong to gets a "Join this project"
dialog instead of the sign-in form. The project's join mode decides what happens
next. "Use another account" signs out.

## Users pane

The Users pane on Home lists every account under its role and shows who is online.
Connected agents come first, with their owner's name. A crown marks the server's
owner. The context menu of someone else's account, or of an agent, starts with:

- **Opened editors…** lists the editors they have open, the one they are in marked
  "Editing". Hover a row to join it. Assets you cannot open are counted, not named.
- **Join active editor** opens the editor they are in and goes to their view once.
  It is greyed, with the reason, when they are offline, in no editor, or in an
  asset you cannot open.
- **In-eye** follows them.

## In-eye

In-eye watches the studio as someone else. It also starts from a right-click on a
person's avatar in an editor.

- Your studio follows their tabs, Home, Settings and Docs. Settings opens on their
  section when you can see it.
- In the 3D editors it follows their camera, pointer, tool and selection. Your own
  tool comes back when you stop. In the other editors the pill says "view not
  synced in this editor".
- The editors and the header take no input until you press Escape, or Stop in the
  pill at the top. Pages still scroll, and the Users pane, the chat and the
  notifications stay usable.
- While they play the game, "… is playing" replaces the Debug page, with "Stop
  following and play".
- The people you watch see an eye and your avatar in their header, and stop you by
  clicking it. In a 3D editor, a dot in your colour on their camera frustum tells
  the others.
- You cannot watch someone who is watching you.

## Managing accounts

Admins change a role or remove an account from the project with its context menu in
the Users pane, or with the `/users` console commands. `/users invite` adds a
member by username.

- Pending access requests show in their own group: approve one with a role, or deny
  it, which frees the username.
- The owner also has "Delete account" (`/users delete`) and can make another
  account the owner (`/users transfer`).

Settings › Project holds the rest:

- **Access**: the [roles](./shell.md#settings--project--access).
- **General**: the default role, the join mode, whether the projects page lists the
  project, and the description newcomers read there.
- **Invitations**: creates and revokes invitation links, and lists the access
  requests. It acts at once, outside the save bar. Its menu entry counts the
  pending requests.

## Share links

Create a view-only link from the asset's Share dialog. Copy or revoke it there, or
in Settings › You › Access keys. Whoever opens it shows as "Guest" with a "via
link" badge.

## Agents

An agent token lets an AI agent on your machine (Claude Code, Codex, Cursor…) join
the studio through `@jolly-pixel/golem`.

1. Create a token in Settings › You › Access keys.
2. Copy the `claude mcp add` line it shows. The token appears only once: copy it
   before closing the panel.
3. In a browser, replace `<checkout>` with the path of your clone of this
   repository. The desktop app prints a line that runs the app itself, without
   Node.js.

"Copy the token" copies the token alone, to swap the one of an agent already set
up. "Change avatar…" on a token's row gives its agent a picture.

An agent shows under its token's name with a "via golem" badge, and the audit names
its edits after both of you, "Golem (Alice)". Disconnect it from its context menu
to keep the token working, or revoke the token to end it for good.

## Golem chat

The chat button of the header, or `/golem` in the console, opens the chat.
`/golem <message>` also sends the message. The pane lists the connected agents with
what they are doing, and one conversation every signed-in person and agent shares.

- Enter sends, Shift+Enter starts a new line.
- A role that only reads, such as `spectator`, cannot write. Share-link guests do
  not see the chat.
- A message from an agent shows a notification while the pane is closed.
- The server keeps the last 200 messages in memory: restarting it empties the chat.

## Audit

Settings › Audit lists what happened in the project, newest first: edits, assets
created, renamed, restored and deleted, folders, tags, settings changes and, for
admins, account activity.

- Selecting a row shows its facts, the changed values of a settings change, and
  buttons to open the asset, a version or a tag while the asset still exists.
- One person's edits to one asset less than 5 minutes apart make one row. Open
  before and Open after show the asset read-only at both ends. Edits by two people
  at the same time share these versions.
- Export CSV downloads every row the filters match.
- Settings › Project › Storage › Audit retention deletes rows, and separately the
  versions they open, past an age in days; 0 keeps them. By default rows stay and
  versions go after 30 days. Tags people named are never deleted.
