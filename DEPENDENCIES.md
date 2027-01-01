# Dependencies

Third-party packages the workspaces need at runtime, peer dependencies included.
Development dependencies are left out, except the ones that ship in an app.

A package used in several places sits in the first section that fits, so anything
outside "Runtime" stays out of exported games.

The section of a row and its "Why" are chosen by hand. After adding or removing a
dependency, run `pnpm run inventory`, then move the "Unsorted" rows to their
section and fill in their "Why". To list a development dependency, add its row with
a "Why" and run the command again.

## Runtime

Ships in exported games.

| Package | License | Used by | Why |
| --- | --- | --- | --- |
| [@dimforge/rapier3d-compat](https://www.npmjs.com/package/@dimforge/rapier3d-compat) | Apache-2.0 | physics.rapier | Rapier physics engine |
| [@jridgewell/trace-mapping](https://www.npmjs.com/package/@jridgewell/trace-mapping) | MIT | cdp, game | Maps compiled positions back to source, for script errors and profiles |
| [@lit-labs/virtualizer](https://www.npmjs.com/package/@lit-labs/virtualizer) | BSD-3-Clause | ui | Renders only the visible rows of the tree |
| [@swc/wasm-typescript-esm](https://www.npmjs.com/package/@swc/wasm-typescript-esm) | Apache-2.0 | scripting | Strips types from shaders in the browser |
| [box3d.js](https://www.npmjs.com/package/box3d.js) | MIT | physics.box3d | Box3D physics engine |
| [es-module-lexer](https://www.npmjs.com/package/es-module-lexer) | MIT | scripting | Finds the imports of a script |
| [lit](https://www.npmjs.com/package/lit) | BSD-3-Clause | 16 workspaces | Web components for the editors and the in-game overlays |
| [three](https://www.npmjs.com/package/three) | MIT | 21 workspaces | 3D rendering |
| [typescript](https://www.npmjs.com/package/typescript) | Apache-2.0 | scripting | Compiles scripts in the browser and powers completion in the script editor |
| [zod](https://www.npmjs.com/package/zod) | MIT | 35 workspaces | Validates and types data at boundaries |

## Authoring

Used by the studio, its editors or the desktop app.

| Package | License | Used by | Why |
| --- | --- | --- | --- |
| [dompurify](https://www.npmjs.com/package/dompurify) | (MPL-2.0 OR Apache-2.0) | editor.script | Sanitizes the HTML of the Markdown preview |
| [electron](https://www.npmjs.com/package/electron) | MIT | desktop, runtime | Desktop app shell |
| [electron-squirrel-startup](https://www.npmjs.com/package/electron-squirrel-startup) | Apache-2.0 | desktop | Handles Windows installer events when the desktop app starts |
| [idb](https://www.npmjs.com/package/idb) | ISC | asset-source, editor.host, event-store | Promise API over IndexedDB, for offline assets, events and unsent edits |
| [marked](https://www.npmjs.com/package/marked) | MIT | editor.script | Parses Markdown |
| [mediabunny](https://www.npmjs.com/package/mediabunny) | MPL-2.0 | asset.sound | Converts imported audio to Ogg |
| [opentype.js](https://www.npmjs.com/package/opentype.js) | MIT | asset.font | Converts font files to typefaces |
| [sugar-high](https://www.npmjs.com/package/sugar-high) | MIT | editor.script | Highlights code in the script editor |
| [update-electron-app](https://www.npmjs.com/package/update-electron-app) | MIT | desktop | Updates the installed desktop app |

## Backend

Used by the server, including the one that runs in the browser offline.

| Package | License | Used by | Why |
| --- | --- | --- | --- |
| [@fastify/rate-limit](https://www.npmjs.com/package/@fastify/rate-limit) | MIT | gate, server | Limits requests per client on HTTP routes |
| [@loglayer/transport-pino](https://www.npmjs.com/package/@loglayer/transport-pino) | MIT | network, server | Connects `loglayer` to `pino` |
| [@mediabunny/server](https://www.npmjs.com/package/@mediabunny/server) | MPL-2.0 | asset.sound | Audio codecs for `mediabunny` in Node.js |
| [@platformatic/fast-s3](https://www.npmjs.com/package/@platformatic/fast-s3) | Apache-2.0 | server | Keeps assets in an S3 bucket |
| [@platformatic/sqlite-js-stream](https://www.npmjs.com/package/@platformatic/sqlite-js-stream) | Apache-2.0 | sqlite | Copies a SQLite database to another storage |
| [@platformatic/sqlite-js-stream-s3](https://www.npmjs.com/package/@platformatic/sqlite-js-stream-s3) | Apache-2.0 | server | Copies event logs to an S3 bucket |
| [ata-validator](https://www.npmjs.com/package/ata-validator) | MIT | network | Validates network messages against JSON Schema in Node.js |
| [chokidar](https://www.npmjs.com/package/chokidar) | MIT | asset-source | Watches asset files on disk |
| [cookie](https://www.npmjs.com/package/cookie) | MIT | accounts, e2e, gate, server | Parses and writes session cookies |
| [fastify](https://www.npmjs.com/package/fastify) | MIT | gate, server | HTTP server |
| [fflate](https://www.npmjs.com/package/fflate) | MIT | asset-server, game | Reads and writes zip archives |
| [hyperid](https://www.npmjs.com/package/hyperid) | MIT | network | Generates ids for pending worker calls |
| [loglayer](https://www.npmjs.com/package/loglayer) | MIT | asset-server, network, server | Logging interface shared by client and server |
| [lru-cache](https://www.npmjs.com/package/lru-cache) | BlueOak-1.0.0 | asset-server | Caches data derived from assets within a byte limit |
| [oxlint](https://www.npmjs.com/package/oxlint) | MIT | scripting | Lints user scripts |
| [picomatch](https://www.npmjs.com/package/picomatch) | MIT | asset-server, asset-source, asset.script | Matches asset paths against glob patterns |
| [pino](https://www.npmjs.com/package/pino) | MIT | network, server | Writes server logs |
| [rate-limiter-flexible](https://www.npmjs.com/package/rate-limiter-flexible) | ISC | accounts | Throttles sign-in attempts |
| [secure-json-parse](https://www.npmjs.com/package/secure-json-parse) | BSD-3-Clause | network | Parses network messages without prototype pollution |
| [sharp](https://www.npmjs.com/package/sharp) | Apache-2.0 | accounts | Processes avatar images |
| [ts-morph](https://www.npmjs.com/package/ts-morph) | MIT | scripting | Reads the behaviors and properties a script declares |
| [ws](https://www.npmjs.com/package/ws) | MIT | network | WebSocket server |

## Golem

Connects AI agents to a studio.

| Package | License | Used by | Why |
| --- | --- | --- | --- |
| [@agentclientprotocol/sdk](https://www.npmjs.com/package/@agentclientprotocol/sdk) | Apache-2.0 | golem | Talks to coding agents from the golem bridge |
| [@modelcontextprotocol/server](https://www.npmjs.com/package/@modelcontextprotocol/server) | Apache-2.0 | golem | Exposes the studio to agents as an MCP server |

## Tooling

Used to develop, test or measure the project.

| Package | License | Used by | Why |
| --- | --- | --- | --- |
| [@playwright/test](https://www.npmjs.com/package/@playwright/test) | Apache-2.0 | cdp, e2e | Drives the browser for e2e tests and performance captures |
| [vite](https://www.npmjs.com/package/vite) | MIT | asset-server, game, network | Optional peer for the development server plugins |

## OpenAlly

Maintained by us.

| Package | License | Used by | Why |
| --- | --- | --- | --- |
| [@openally/atomic-fs](https://www.npmjs.com/package/@openally/atomic-fs) | MIT | asset-source, desktop, server | Writes files without leaving them half written after a crash |
| [@openally/emitt](https://www.npmjs.com/package/@openally/emitt) | MIT | 30 workspaces | Typed event emitter |
| [@openally/mutex](https://www.npmjs.com/package/@openally/mutex) | MIT | accounts, network, server | Limits concurrent password hashing and project changes |
| [@openally/result](https://www.npmjs.com/package/@openally/result) | MIT | asset-server, asset-source, event-store, network | Returns failures as values |
| [@openally/servo](https://www.npmjs.com/package/@openally/servo) | MIT | asset-server, asset-source, server | Serves static files and payloads over HTTP |
