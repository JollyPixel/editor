# CommandConsole

Holds the commands and variables of one console and runs what the user types. It has no DOM.

```ts
import { CommandConsole } from "@jolly-pixel/console";

const commands = new CommandConsole();
```

Editors do not create one: `editor.host` passes it as `context.commands`.

## Features

An editor registers its entries feature by feature. A feature registers one namespace and returns
it.

```ts
import {
  bindProperty,
  registerConsoleFeatures,
  type CommandConsole,
  type ConsoleFeature,
  type RegistrationHandle
} from "@jolly-pixel/console";

function brushConsole(
  commands: CommandConsole,
  { brush }: Pick<VoxelMapWorkspace, "brush">
): RegistrationHandle {
  const namespace = commands.registerNamespace("brush", {
    description: "Voxel brush"
  });
  namespace.registerVariable("size", {
    type: "number",
    description: "Brush size in voxels, from 1 to 16",
    ...bindProperty(brush, "size")
  });

  return namespace;
}

const CONSOLE_FEATURES: readonly ConsoleFeature<VoxelMapWorkspace>[] = [
  brushConsole
];

const features = registerConsoleFeatures(
  context.commands,
  CONSOLE_FEATURES,
  workspace
);

// on dispose
features.unregister();
```

- Type the context as only what the feature uses, so tests can pass just that.
- If a feature throws, the ones already registered are removed and the error is rethrown.

## Namespaces

```ts
registerNamespace(
  address: string,
  meta?: { description?: string; }
): ConsoleNamespace;
```

- In namespace `brush`, the command `grow` runs as `/brush.grow` and the variable `size` is
  `brush.size`. Entries registered on `commands` itself have no prefix.
- Dots nest: `pixelart.keybinds` does not need `pixelart` to be registered. A package embedded in
  several editors nests its namespaces under its own name.
- Names match `[A-Za-z_][A-Za-z0-9_-]*` and are case-insensitive.
- Registering an existing name replaces the previous entry, and a namespace's whole content.
- Every registration returns a handle with `unregister()`, which does nothing once the entry has
  been replaced.

## Variables

```ts
brush.registerVariable("mode", {
  type: "enum",
  description: "Build places blocks, replace repaints occupied cells",
  enumValues: ["build", "replace"],
  get: () => brushStore.mode,
  set: (mode) => {
    brushStore.mode = mode;
  }
});
```

```ts
interface VariableDef<TValue> {
  type:
    | "string" | "number" | "boolean" | "enum"
    | "string[]" | "number[]" | "boolean[]";
  description: string;
  // "enum" only, must list every value get() can return
  enumValues?: readonly string[];
  get(): TValue;
  set(value: TValue): void | false | Promise<void | false>;
}
```

- `set` rejects a value by returning `false` or throwing.
- After `set`, the console prints what `get` returns, so a clamped value shows as clamped.
- A list cannot hold an empty item.
- The console stores nothing; persist the value in `set` if it must survive a reload.
- `bindProperty(target, key)` supplies `get` and `set` for a writable property.

## Commands

```ts
brush.registerCommand("grow", {
  description: "Grow or shrink the brush",
  args: [
    { name: "delta", type: "number", required: true }
  ],
  execute: ({ delta }, ctx) => {
    brushStore.resize(delta);
    ctx.print(`brush size ${brushStore.size}`);
  }
});
```

```ts
interface CommandDef {
  description: string;
  args?: readonly ArgDef[];
  // args are validated and typed from the definition
  execute(args, ctx: CommandContext): CommandResult | Promise<CommandResult>;
  // close the console after a successful run, default false
  closeOnExecute?: boolean;
}

interface ArgDef {
  name: string;
  type: "string" | "number" | "boolean" | "enum";
  // default false
  required?: boolean;
  // "enum" only
  enumValues?: readonly string[];
  // last "string" argument only: takes the rest of the line
  rest?: boolean;
  autocomplete?: () => readonly string[] | Promise<readonly string[]>;
}

interface CommandContext {
  print(text: string): void;
  error(text: string): void;
  // aborts when the command is unregistered or replaced
  signal: AbortSignal;
}

type CommandResult = void | (() => void | Promise<void>);
```

- Arguments are positional, required ones first. An invalid definition throws at registration.
- A throw or rejection is printed as an error.

### Reverting

Return a function from `execute` to let `/revert` undo the command:

```ts
execute: () => {
  const before = settings.snapshot();
  settings.reset();

  return () => settings.restore(before);
}
```

Variable changes are revertible without any code. The console keeps the last 100 changes.

## Built-in commands

- `/help [name]` describes the scope, or one entry.
- `/cd [namespace]` enters a namespace, see [Scope](./grammar.md#scope).
- `/revert [count]` undoes the last changes, 1 by default.
- `/script [namespace]` edits variables as text, see [Scripts](./grammar.md#scripts).
- `/clear` empties the output.

## Other members

```ts
interface CommandConsole {
  // Runs a line as typed in the prompt. Never rejects; resolves to the printed entries
  submit(line: string): Promise<ScrollbackEntry[]>;
  // Show and hide the mounted jolly-console
  open(): void;
  close(): void;
  // What /cd and /script call; both throw on an unknown namespace
  enter(address: string): RegisteredNamespace;
  editScript(namespace?: string): VariableScript;
  // Removes every entry, built-ins included
  unregister(): void;
  clearScrollback(): void;

  readonly scope: RegisteredNamespace;
  // Lookups by full address: resolveVariable("brush.size"), resolveCommand("brush.grow")
  readonly registry: ConsoleRegistry;
  // Last 500 entries
  readonly scrollback: readonly ScrollbackEntry[];
  // Last 100 lines
  readonly history: InputHistory;
}

interface ScrollbackEntry {
  readonly id: number;
  readonly kind: "echo" | "info" | "error";
  readonly text: string;
  readonly pending: boolean;
}
```

## Events

`commands.subscribe(event, listener)` returns a function that unsubscribes.

```ts
type CommandConsoleEvents = {
  "registry-changed": () => void;
  "scrollback-changed": () => void;
  "scope-changed": () => void;
  "open-requested": () => void;
  "close-requested": () => void;
  // the element is shown
  opened: () => void;
  "script-requested": (script: VariableScript) => void;
};
```
