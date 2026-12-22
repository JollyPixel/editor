# Remote consoles

Shows the commands of one page in the console of another, through a `MessagePort`. The studio uses
it for editor frames.

```ts
import {
  ConsoleMirror,
  ConsoleServer
} from "@jolly-pixel/console";

const { port1, port2 } = new MessageChannel();

// The page that registers commands
const server = new ConsoleServer(editorCommands, port1);

// The page that shows the console
const mirror = new ConsoleMirror(port2, shellCommands, {
  onConflict: (namespace) => console.warn(`${namespace} is already registered`)
});
mirror.active = true;
```

## ConsoleServer

- Shares every namespace, but not the root commands and variables.
- `close()` cancels running commands and closes the port.

## ConsoleMirror

- `active` adds the shared namespaces to the local console, or removes them and cancels their
  running commands. Default `false`.
- `refresh()` asks for the current values. It already runs when the console opens and after each
  command or write; in between, a variable shows the last value received.
- `close()` removes the namespaces and closes the port. Pending calls reject with
  `RemoteCancelledError`.
- On a name conflict the local namespace wins and `onConflict` is called.
- Reading a variable whose remote `get` throws raises `RemoteValueMissingError`.
