# Golem architecture

A golem is a Node peer of the studio's `/ws-sync` socket. It acts with its token owner's role, through the same rooms and commands as an editor. Terms are defined in the [glossary](./GLOSSARY.md).

## Three ways in, one peer

```mermaid
flowchart TB
  subgraph Owner["Owner's machine"]
    Bridge["jolly-golem bridge"] -->|"ACP"| Agent["AI agent"]
    Agent -->|"tools"| Mcp["jolly-golem mcp"]
    Script["SDK script"]
  end
  Mcp --> Golem["Golem"]
  Script --> Golem
  Golem --> Studio["studio: asset-catalog, agent-chat, asset rooms"]
  Bridge -->|"agent-chat only"| Studio
```

- The golem reuses the browser's network client, catalog client and each kind's synced document.
- Code: `src/peer/`, `src/chat/`.

## Assets stay open while someone holds them

```mermaid
flowchart TB
  Caller["golem.open(id)"] --> Open["OpenAssets"]
  Map["voxel map<br/>studio.open(blockset)"] --> Open
  Open --> Asset["GolemAsset<br/>joins room kind:assetId"]
```

- Opening an asset twice returns the same one. It leaves its room when its last holder closes it.

## A batch and its answers

```mermaid
flowchart TB
  Apply["apply(commands)"] --> Check["schema, rights and locks"]
  Check --> Local["applied to the local document<br/>the sync client sends it"]
  Local --> Answer["studio answers"]
  Answer -->|"confirmed"| Settled["settled() resolves"]
  Answer -->|"refused"| Refused["rolled back, CommandRefusedError"]
  Answer -->|"denied or token revoked"| Failed["every unanswered command fails"]
```

- The golem never sends commands on a room itself: it edits the document, as an editor does. A kind may send relay requests, as a script asks the studio to lint it.
- Code: `GolemAsset` and `SentCommands` in `@jolly-pixel/golem.kit`.

## Kinds come from asset packages

```mermaid
flowchart TB
  Manifest["project-manifest.json<br/>kindPackages"] --> Kinds["GolemKinds"]
  Entry["each asset package's golem entry<br/>GOLEM_KINDS"] --> Kinds
  Kinds --> Open["Golem.open"]
  Kinds --> Tools["asset_open, asset_intent"]
```

- The golem knows no kind. A package builds each kind with `golemKind(editableKind, Asset, { intents, guide })` from `@jolly-pixel/golem.kit`.
- Code: `src/kinds/`; each kind in its asset package's `src/golem/`.

## MCP tools stay kind-neutral

```mermaid
flowchart TB
  Agent["AI agent"] --> Tools["catalog, asset, presence, chat tools"]
  Agent --> Run["script_run"]
  Tools --> Session["GolemSession: one Golem"]
  Run -->|"node with the token"| Child["script in the scripts folder"]
```

- A new kind adds no tool: `asset_open` lists its intents and guide, and `asset_intent` runs one.
- The token stays in the server's process, so the agent scripts as the golem without holding it.
- Code: `src/mcp/`, `src/bin/jolly-golem.ts`.

## Captures and snapshots come from the owner's studio

```mermaid
flowchart TB
  Tool["profile_capture"] --> Profiler["GolemProfiler"]
  Snapshot["render_snapshot"] --> Golem["golem.snapshot"]
  Profiler -->|"studio-requests room"| Server["server: owner's studio holding the target"]
  Golem -->|"studio-requests room"| Server
  Server --> Studio["studio: editor frame, preview page or Play"]
  Studio -->|"capture JSON"| Profiler
  Studio -->|"PNG as base64"| Golem
  Profiler -->|"parseCapture, summary, compareCaptures"| Tool
```

- Only a browser can render, so the golem asks; it summarizes and compares in Node, keeping the last 8 captures.
- A snapshot falls back to any studio of the owner, since the preview page renders assets no tab holds.
- Code: `src/profiler/`, `src/mcp/tools/profile.ts`, `src/mcp/tools/snapshot.ts`; the room in `@jolly-pixel/server`.

## The bridge turns the chat into prompts

```mermaid
flowchart TB
  Owner["owner's message"] --> Bridge["GolemBridge"]
  Bridge -->|"session/prompt"| Agent["ACP agent"]
  Agent -->|"permission request"| Bridge
  Bridge -->|"golem tool"| Allowed["allowed"]
  Bridge -->|"script_run, catalog_restore, other tool"| Pane["owner answers in the pane"]
```

- A second peer on the token, next to the MCP server's golem. It runs one turn at a time.
- Its state lives in presence, so the server keeps nothing.
- Code: `src/bridge/`, the `bridge` command of `src/bin/jolly-golem.ts`.

API: [Golem](./docs/Golem.md), [GolemAsset](./docs/GolemAsset.md), [ChatChannel](./docs/ChatChannel.md), [MCP server](./docs/Mcp.md), [Bridge](./docs/Bridge.md).
