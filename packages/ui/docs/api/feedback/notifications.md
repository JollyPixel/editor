# `jolly-notifications`

Notification chips in a corner of the window. A `NotificationQueue` holds them.

```ts
import "@jolly-pixel/ui/elements/notifications";
import { NotificationQueue } from "@jolly-pixel/ui";

const queue = new NotificationQueue();
const stack = document.createElement("jolly-notifications");
document.querySelector("jolly-scope").append(stack);
stack.attach(queue);

queue.notify({ tone: "success", title: "Map saved" });

const upload = queue.notify({
  tone: "loading",
  title: "Uploading",
  progress: 0
});
upload.update({ progress: 0.5 });
upload.update({ tone: "success", title: "Uploaded", progress: null });
```

## Properties

```ts
interface Notifications {
  placement: NotificationPlacement; // default "bottom-end"
  label: string; // accessible name, default "Notifications"

  attach(queue: NotificationQueue): void;
}

type NotificationPlacement =
  | "top-start"
  | "top-end"
  | "bottom-start"
  | "bottom-end";
```

## `NotificationQueue`

```ts
new NotificationQueue(options?: NotificationQueueOptions)

interface NotificationQueueOptions {
  max?: number; // default 5, loading chips are never evicted
  durations?: Partial<NotificationDurations>; // ms per tone
}

interface NotificationQueue {
  notify(init: NotificationInit): NotificationHandle;
  dismiss(id: string): void;
  clear(): void;
  pause(): void; // stops the timers
  resume(): void;
  // Not called with the current entries.
  subscribe(listener): () => void;
  dispose(): void;
}

interface NotificationInit {
  tone: "success" | "info" | "warning" | "error" | "loading";
  title: string;
  message?: string;
  source?: string; // small line above the title
  progress?: number | null; // 0 to 1, null: no bar
  duration?: number | null; // ms, null: stays until dismissed
}

interface NotificationHandle {
  readonly id: string;
  update(patch: Partial<NotificationInit>): void;
  dismiss(): void;
}
```

- By default, `success` lasts 4 s, `info` 5 s and `warning` 8 s. `error` and
  `loading` stay until dismissed.
- Code that only raises notifications can depend on `Notifier`, the `notify`
  part of the queue.

## Styling

- Parts: `chip`, with a `data-tone` attribute.
- `--jolly-notifications-inset`: default `--jolly-space-3`.
- `--jolly-notifications-width`: default `320px`.
- `--jolly-notifications-gap`: default `--jolly-space-2`.
- `--jolly-notifications-rise`: default `8px`.
- `--jolly-notifications-enter-duration`, `-exit-duration`, `-easing`
