# jolly-console

The Lit dialog that displays a [`CommandConsole`](./CommandConsole.md). It needs the `lit` and
`@jolly-pixel/ui` peers.

```ts
import { CommandConsole } from "@jolly-pixel/console";
import "@jolly-pixel/console/element";

const element = document.createElement("jolly-console");
element.console = new CommandConsole();
document.body.append(element);
```

`editor.host` already mounts one per editor page.

```ts
interface Console extends LitElement {
  console: CommandConsole | null;
  readonly open: boolean;
  show(): Promise<void>;
  hide(): void;
  // false when no console is set
  toggle(): boolean;
  // Opens the console on a script from commands.editScript()
  editScript(script: VariableScript): Promise<void>;
}
```

Ctrl+K (Cmd+K on macOS) toggles it, even from a text field, and the page does not receive that
keydown. `isToggleShortcut(event)`, from the main entry, recognizes that shortcut.

## Styling

```css
jolly-console {
  --jolly-console-width: min(640px, calc(100vw - 32px));
  --jolly-console-top: 30vh;
}
```

The console follows the page theme. Set the `theme` attribute to force one.
