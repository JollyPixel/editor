# Logger

`Systems.Logger` writes leveled messages filtered by namespace. Every
[World](world.md) owns one as `world.logger`; any other code can construct its
own.

```ts
import { Systems } from "@jolly-pixel/ecs";

const logger = new Systems.Logger({
  level: "debug",
  namespaces: ["boot.*"]
});
const boot = logger.child({ namespace: "boot" });

boot.debug("scene loaded", { scene: "Game" });
// [DEBUG] [boot] scene loaded { scene: "Game" }
```

## Options

```ts
type LogLevel = "void" | "trace" | "debug" | "info" | "warn" | "error" | "fatal";

interface LoggerOptions {
  /** @default "info" */
  level?: LogLevel;
  /** @default [] */
  namespaces?: string[];
  /** @default console */
  adapter?: ConsoleAdapter;
  listener?: (entry: LogEntry) => void;
}

interface LogEntry {
  readonly level: Exclude<LogLevel, "void">;
  readonly namespace: string;
  readonly message: string;
  readonly meta: Record<string, unknown> | undefined;
}
```

A message is written when its level is at least `level`. A `trace`, `debug`
or `info` message also needs its logger's namespace to match one of
`namespaces`; `warn`, `error` and `fatal` are written whatever the namespace.
With no namespaces, only warnings and errors are written; `"void"` silences
every level.

- `"boot.*"` matches `boot` and everything below it, and `"*"` every namespace.
  In the middle of a pattern, `*` matches one level and `**` any number.
- `adapter` is where messages go: any object with the `log`, `warn` and `error`
  methods of `console`.
- `listener` receives each written message, unformatted.

The engine logs on children of `world.logger`:

- `ecs.world`: connect, start, stop and dispose.
- `ecs.scene-manager`: scene changes.
- `ecs.file-scene` and `ecs.scene-instance`: what a scene file could not build.
- `ecs.behavior`: unknown behaviors and missing components.
- `ecs.component`: components an error stopped in an editor preview.
- `scene.<name>`: the `logger` of the scene named `<name>`.

## Children

```ts
child(options: { namespace: string }): Logger;
```

A child appends its namespace to its parent's (`boot` then `scene` gives
`boot.scene`). Loggers of one tree share their settings: assigning `level`, or
calling `enableNamespace` or `disableNamespace`, on one applies to all.

## Writing

```ts
trace(msg: string, meta?: Record<string, unknown>): void;
debug(msg: string, meta?: Record<string, unknown>): void;
info(msg: string, meta?: Record<string, unknown>): void;
warn(msg: string, meta?: Record<string, unknown>): void;
error(msg: string, meta?: Record<string, unknown>): void;
fatal(msg: string, meta?: Record<string, unknown>): void;
```

`trace`, `debug` and `info` go to `adapter.log`, `warn` to `adapter.warn`,
`error` and `fatal` to `adapter.error`.

## Steps

```ts
step<T>(
  name: string,
  run: () => Promise<T>,
  meta?: Record<string, unknown>
): Promise<T>;
```

Runs `run` and returns its result. It writes `<name> started`, then
`<name> done` with its duration, at debug level. When `run` rejects, it writes
`<name> failed` at error level and rethrows.

A step that resolves also shows in the DevTools Performance panel, as
`<namespace>:<name>`.

```ts
const workspace = await logger.step("scene", () => scene.ready);
// [DEBUG] [editor] scene started
// [DEBUG] [editor] scene done { ms: 12 }
```
