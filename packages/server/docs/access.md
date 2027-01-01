# Access

An account belongs to the server and a membership to a project: one sign-in
covers every project of the server. Signing in needs HTTPS or `localhost`.

Accounts live in `accounts.db`, in the server's [state folder](./projects.md#hosting).
Keep it out of Git.

## Owner

The first account to register owns the server and is an admin of every project.

- Set `JOLLY_MASTER_PASSWORD` so that a stranger cannot claim it: the first
  registration must give it, later ones never do. To change it, restart with a new
  value.
- Without it, registration is open and the server warns at startup.
- Only the owner creates, imports, renames, archives or deletes projects, and
  deletes accounts.
- No admin can remove the owner or change its role. The owner can transfer the
  server to another account, and stays an admin of every project.

## Roles

The `access` section of `.jollypixel/project.json` sets the roles of a project.
These are the defaults:

```json
"access": {
  "defaultRole": "spectator",
  "roles": {
    "member": { "*": "write" },
    "spectator": {
      "*.$join": "write",
      "*.$presence": "write",
      "*": "read"
    }
  },
  "join": "request",
  "guests": false
}
```

- `admin` is built in and cannot be declared. Only an admin changes this section.
- `studio.$settings` opens the project settings. `"write"` also lets the role
  change them.
- `studio.$audit` opens the audit. `*` grants neither of these two.
- `studio.$share` with `"write"` lets a role create share links.
- `studio.$export` with `"write"` lets a role export the game and the project.

A role change reconnects the account's open tabs under the new role.

## Trusting script authors

Scripts and shaders run inside the studio's page. Whoever may edit them can act
with the session of anyone who plays the game or opens the editor that runs them,
in every project that person can reach.

- Let only people you trust that much edit scripts and shaders, and import only
  projects you trust.
- Play an unknown project from an account that is not the owner's, or signed out
  when it takes [guests](#guests).

## Password confirmation

The studio asks for your password again before a change that gives someone rights
or deletes something for everyone:

- changing a role, approving a request, adding a member or creating an invitation;
- changing the access rules;
- creating an agent token;
- transferring the server, or deleting an account or a project.

Each password entered allows one change, within a minute. A change your role does not
allow is refused without asking. Wrong passwords count as
failed sign-ins. An account without a password, created by a
[trusted sign-in](./trusted-sign-in.md), is not asked, and neither is removing a
project from a list that keeps its folder.

This stops a script from making these changes silently. It cannot stop one from
showing a fake password prompt, so be suspicious of a prompt you did not cause.

## Joining

`join` decides what happens when an account registers from the project, or enters
it signed in from another one:

- `request` (default): an admin approves the access request with a role, or
  denies it.
- `open`: the account joins at once with `defaultRole`.
- `invite`: refused. An admin adds members by username or with an invitation.

Set `listed` to show the project to visitors on the projects page. An
invite-only project shows only when it takes guests.

## Guests

Set `guests` to let anyone with the project's URL in without an account. It is off
by default, and stays off until the server has an owner.

- A guest gets a random name, such as `Guest25050`, which their browser keeps.
- They see every asset and play the game, and change nothing. They read neither the
  settings nor the audit, the golem chat and the list of accounts.
- `/play/` under the project's URL starts its default scene, for a link to share
  outside the studio. The scripts of the game are readable by whoever plays it.
- A server takes 500 guest connections per project at once.
- Turning `guests` off disconnects the guests at once.

## Invitations

An invitation is the project's URL with an `invitation` query parameter. It lets
one person join with a chosen role, whatever the join mode.

- It works once and lasts 7 days, unless an admin revokes it.
- It can be bound to an email, which only a GitHub or Google account vouching for
  that address may use.
- It is shown once: the server stores a digest.

## Share links

A share link opens one asset and its dependencies, view-only, without an account.
It lasts 1, 7 or 30 days, or never expires. Its creator or an admin revokes it.

A link gives no more than its creator's current role: it stops opening once that
role can no longer share or open the asset, and works again if the role can. A
dependency the creator cannot open stays closed to its guests.

## Agent tokens

An agent token lets an AI agent join as a peer through `@jolly-pixel/golem`.

- The agent has its owner's current role, never more.
- Tokens never expire, and signing out does not disconnect them. Revoking one
  disconnects its agent for good.
- It is shown once: the server stores a digest.

## Removing an account

An admin removes an account from a project, and it keeps its other projects. The
owner deletes one from the server, with its memberships, sessions, share links
and agent tokens.
