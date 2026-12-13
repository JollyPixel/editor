# EditorVisibility

Tells whether anybody can see the editor: the shell shows it and its page is
visible. It comes from `@jolly-pixel/editor.host/viewport`.
[`PeerFrustums`](./PeerFrustums.md) reads it to stop sharing the camera while
the editor is hidden.

```ts
const visibility = EditorVisibility.page;

visibility.watch((visible) => {
  console.log(visible ? "on screen" : "hidden");
}, signal);
```

## Static properties

```ts
static readonly page: EditorVisibility;
```

The instance for the current document, created on first read. A framed editor
sets its `shown` from the shell's
[`jolly-visibility`](../shell/Shell.md#messages); a standalone editor leaves it
`true`.

## Constructor

```ts
new EditorVisibility(document: VisibilityDocument);

interface VisibilityDocument extends EventTarget {
  readonly visibilityState: DocumentVisibilityState;
}
```

Follows the `visibilitychange` events of `document` for as long as the
document lives. Pass a fake document in tests.

## Properties

```ts
readonly visible: boolean;
shown: boolean;
```

`visible` is `true` while `shown` is `true` and the document's
`visibilityState` is `"visible"`. `shown` defaults to `true`; set it to
`false` when the shell hides the editor, as for a tab in the background.

## Methods

```ts
watch(listener: (visible: boolean) => void, signal: AbortSignal): void;
```

Calls `listener` with the current `visible`, then each time it changes, until
`signal` aborts. An aborted `signal` registers nothing.
