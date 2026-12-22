# `jolly-log`

A feed of short messages that fade out. A `LogQueue` holds the entries.

```ts
import "@jolly-pixel/ui/elements/log";
import { LogQueue } from "@jolly-pixel/ui";

const queue = new LogQueue();
const log = document.createElement("jolly-log");
queue.subscribe((entries) => {
  log.entries = entries;
});

queue.push("Camera switched to free fly");
queue.push(html`<b>${peer.displayName}</b> has joined`);
```

## Properties

```ts
interface LogElement {
  entries: readonly LogEntry[]; // property only, newest first
  live: "polite" | "off"; // screen reader announcements
  readonly empty: boolean; // reflected
}
```

Position the element yourself. It has no background and ignores the pointer.

## `LogQueue`

```ts
new LogQueue(options?: LogQueueOptions)

interface LogQueueOptions {
  max?: number; // default 5
  gracePeriod?: number; // ms before an entry expires, default 10_000
}

interface LogQueue {
  readonly entries: readonly LogEntry[]; // newest first
  push(content: string | TemplateResult): string; // the new id
  dismiss(id: string): void;
  clear(): void;
  // Not called with the current entries.
  subscribe(listener): () => void;
  dispose(): void;
}
```

## Styling

- `--jolly-log-gap`: default `--jolly-space-1`.
- `--jolly-log-max-width`: default `320px`.
- `--jolly-log-rise`: default `4px`.
- `--jolly-log-color`, `--jolly-log-shadow`: follow `color-scheme`.
- `--jolly-log-enter-duration`, `--jolly-log-exit-duration`,
  `--jolly-log-easing`
