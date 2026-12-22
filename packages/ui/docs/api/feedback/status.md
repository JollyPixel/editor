# Status elements

## `jolly-message`

A line of text: an empty state, a hint or an error.

```html
<jolly-message>No materials yet.</jolly-message>
<jolly-message tone="danger" role="alert">
  Loading failed.
</jolly-message>
```

```ts
interface Message {
  tone: "muted" | "danger" | "warning"; // default "muted"
  flush: boolean; // no padding
}
```

Add `role="alert"` or `role="status"` when it reports the result of an action.

## `jolly-progress`

```html
<jolly-progress value="37" max="100" label="Loading"></jolly-progress>
```

```ts
interface Progress {
  value: number | null; // null: indeterminate
  max: number; // default 1
  label: string;
  valueText: string; // attribute value-text
  animated: boolean;
  completed: boolean;
}
```

- Parts: `track`, `indicator`.

## `jolly-spinner`

```html
<jolly-spinner label="Adding texture"></jolly-spinner>
```

Without a `label`, it is hidden from assistive technology.

- Parts: `spinner`.
- `--jolly-spinner-size`: default `1em`.
- `--jolly-spinner-thickness`: default `2px`.
- `--jolly-spinner-duration`: default `700ms`.
- `--jolly-spinner-color`, `--jolly-spinner-track`

## `jolly-loading`

The full-screen loading and fatal error view of a runtime.

```ts
const loading = document.createElement("jolly-loading");
document.body.append(loading);

await loading.start();
loading.showAsset("textures/world-atlas.png");
loading.updateProgress(37, 120);
await loading.complete();
```

```ts
interface Loading {
  readonly started: boolean;
  readonly completed: boolean;
  readonly progressPercentage: number;

  start(): Promise<void>;
  showAsset(name: string): void;
  updateProgress(value: number, max: number): void;
  // Fades out, removes the element, then calls callback.
  complete(callback?: () => void): Promise<void>;
  error(error: Error): void; // shows the stack of error.cause
  dismiss(): Promise<void>; // fades out and removes the element
}
```
