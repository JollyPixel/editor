# MCP server

`jolly-golem mcp` runs a stdio MCP server over one [Golem](./Golem.md), for agents such as Claude Code, Codex or Cursor. Its tools cover reads and small edits; procedural work belongs in a script on the SDK.

## Registering it

Build the package (`pnpm --filter @jolly-pixel/golem run build`), create a token on the studio's Agents page, then register the server. For Claude Code, the Agents page prints the line:

```sh
claude mcp add jollypixel --env JOLLY_GOLEM_TOKEN=<token> -- node <checkout>/packages/golem/dist/bin/jolly-golem.js mcp --url <studio url>
```

The desktop app installs its own launcher, so its Agents page prints a line that runs the app instead of `node` and a checkout.

`--url` defaults to `JOLLY_STUDIO_URL` and `--token` to `JOLLY_GOLEM_TOKEN`. `--project` is the `projectRoot` the project's kind packages resolve from, `JOLLY_PROJECT` or the current folder by default: pass the studio's project folder when it has kind packages of its own. The server exits at once without a URL or a token. It connects to the studio as soon as it starts, so the golem hears the chat before the agent's first tool call. When the studio is down, the server still starts: tools answer with `StudioUnreachableError`, and each call tries to connect again. `--scripts` is the folder `script_run` runs scripts from, the package's `local/` folder by default.

`--chat` sets how the agent reads the golem chat: `standalone` (the default) polls it with `chat_next`, `channel` also pushes the owner's messages (see below), and `bridged` leaves out `chat_say` and `chat_next`: the [bridge](./Bridge.md) starts the server that way, since it delivers the owner's messages as prompts and posts the agent's replies itself.

### Waking an idle Claude Code session

Without the bridge, the agent reads the chat only when it calls `chat_next`, so a session waiting at the prompt never sees a message. `--chat channel` pushes each message the token's owner writes to Claude Code as a [channel](https://code.claude.com/docs/en/channels.md) event, which starts a turn:

```sh
claude mcp add jollypixel --env JOLLY_GOLEM_TOKEN=<token> -- node <checkout>/packages/golem/dist/bin/jolly-golem.js mcp --url <studio url> --chat channel
claude --dangerously-load-development-channels server:jollypixel
```

- Channels are a Claude Code research preview. They need an interactive session (not `-p`), and on a Team or Enterprise plan an Owner must enable them first.
- The event's content is the message text, with `username` and, when the message names an asset, `asset_id` as attributes. The agent answers with `chat_say`.
- Only the owner's messages are pushed, since the golem acts with the owner's role. Other people's messages wait for `chat_next`.

`jolly-golem status` connects once, prints the studio status as JSON and exits.

## Tools

Tools answer with compact JSON. A result over 32,000 characters becomes `{ truncated: true, length, head }`, `head` holding its first characters. A failure, such as a denied or refused command, is an error result carrying the SDK's error message.

- `studio_status`: the studio URL, the golem's role, the connected peers, the open assets with their unanswered commands and peers, and `unreadChat`, the number of chat messages `chat_next` would return.
- `catalog_list({ folder?, kind? })`: assets as `{ assetId, kind, path }`, sorted by path.
- `catalog_create({ path, kind? })`: creates an empty asset and returns its `assetId`.
- `catalog_duplicate({ assetId, path, companions? })`: copies an asset and returns the copy's `assetId`. `companions` lists the referenced assets to copy too, under the copy's name; the copy shares the others. Two assets with the same extension, such as two models of a scene, cannot be copied in one call.
- `catalog_rename({ assetId, to })`
- `catalog_preview({ assetId })`: the preview as image content, or a text result when the kind has none.
- `catalog_tag({ assetId, name, message? })` and `catalog_restore({ assetId, tag })`.
- `asset_open({ assetId })`: joins the asset's room and returns its kind and schema resource. When the kind has them, it adds `guide`, Markdown on working with the kind, and `intents`, each `{ name, description, input }` with `input` a JSON Schema.
- `asset_intent({ assetId, intent, input? })`: runs one of the kind's intents and answers `{ assetId, intent, result }` once the studio accepted its commands. `result` is what the asset method of the same name returns, and is left out when it returns nothing. An unknown intent fails with `UnknownIntentError`, an input outside the intent's schema with `IntentInputError`. Each asset package documents its kinds' intents in its `docs/Golem.md`, such as `addActors` for a scene, `fillBox` for a voxel map or `change` for an environment.
- `asset_close({ assetId })`
- `asset_read({ assetId })`: the document as JSON.
- `asset_apply({ assetId, commands })`: applies up to 500 commands and answers once the studio accepted them all.
- `profile_capture({ assetId?, frames? })`: records `frames` (default 120, at most 600) of the asset's editor, or without `assetId` of the game in "Play with profiler", in a studio of the golem's owner, through [`golem.profiler`](./Golem.md#profiler). Answers `{ captureId, target, duration, frameCount, frames, metrics, rendering?, slowestSpans }`: the frame time summary, each metric's description and summary, and the 10 slowest spans, numbers rounded to 3 decimals. `jollypixel://docs/profiler/reading-captures.md` explains them.
- `render_snapshot({ assetId, views?, size? })`: one PNG of the asset as image content, then a text result `{ views, width, height }`, through [`golem.snapshot`](./Golem.md#snapshots). `size` is the image's long edge, 128 to 1,536 pixels, default 1,024. `views` lists up to 7 of `"editor"`, `"iso"`, `"front"`, `"back"`, `"left"`, `"right"` and `"top"`. When `views` is left out, it uses `"editor"` if the studio it reaches shows the asset's editor on screen, and `"iso"` otherwise. Several views come as one grid, each cell labelled.
- `profile_compare({ before, after })`: compares two captures by id and answers `{ frames, changed, withinNoise }`: the frame time change, the metrics that changed beyond noise, and the ids of those within noise.
- `presence_activity({ assetId, label, progress? })`: publishes the golem's activity on the asset.
- `presence_clear()`: clears it.
- `chat_say({ text, assetId? })`: writes in the golem chat and returns the message's `id` and `at`.
- `chat_next({ timeoutMs? })`: what people wrote since the last call, as `{ username, text, assetId?, at }`. Waits up to `timeoutMs` (default 30,000, at most 120,000) when nothing is unread, then returns `[]`. Under `--chat channel`, the owner's messages arrive as channel events instead.
- `script_run({ script, args?, timeoutMs? })`: runs `node <script>` in the scripts folder, which is also its working directory, with `JOLLY_STUDIO_URL`, `JOLLY_GOLEM_TOKEN` and `JOLLY_PROJECT` set to the server's, so a script connects under the golem's name without the token reaching the agent. Answers `{ exitCode, timedOut, stdout, stderr }`, each output cut to its last 8,000 characters. A path outside that folder, links followed, fails, as does a file that is not `.ts`, `.mts`, `.cts`, `.js`, `.mjs` or `.cjs`. Stops the script after `timeoutMs` (default 120,000, at most 600,000).

`asset_read`, `asset_apply`, `asset_intent` and `presence_activity` open the asset when it is not open yet.

## Resources

- `jollypixel://guide`: the skill, `skill/SKILL.md`, then the project's root `AGENTS.md` under `## This project`, read from the catalog each time, cut at 32,000 characters. Without that file the guide is the skill alone; when the studio or the file cannot be read, a line saying so takes its place.
- `jollypixel://schemas/<kind>`: the JSON Schema of a kind's commands. Listing and reading them connect to the studio first.
- `jollypixel://docs/<package>/<file>`: a package's `docs/` page from the checkout or the installed packages, named without the `@jolly-pixel/` scope, such as `jollypixel://docs/golem/Golem.md`.

## `GolemMcpServer`

`@jolly-pixel/golem` exports the server for other transports:

```ts
import { GolemMcpServer } from "@jolly-pixel/golem";

const server = new GolemMcpServer({ url, token });
await server.connect(transport);
// …
await server.close();
```

`new GolemMcpServer(options?)` takes the [`Golem.connect` options](./Golem.md#options), plus `chat`, one of `GOLEM_CHAT_MODES` (`"standalone"` by default, `"channel"` or `"bridged"`, as `--chat` above), and `scriptsDir`, as `--scripts`. It throws `TypeError` when they and the environment give no URL or no token. `connect(transport)` serves MCP on any MCP SDK transport and starts connecting the golem, and `close()` ends it and disconnects the golem. `mcp` is the underlying `McpServer`.

## Rendering summary

When pass counters are available, `profile_capture` includes `rendering`. It reports the latest observed settings, recorded renderer frame count, calls and unattributed calls per renderer frame, and the number of negative remainders. Passes are grouped by name, camera and target configuration. Draw averages include frames where the pass did not run. GPU milliseconds average measured runs only and are null without measurements. Renderer frame counts can differ from CPU frame counts while queries are pending.
