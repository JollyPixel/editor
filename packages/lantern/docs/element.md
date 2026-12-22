# jolly-lantern

The Lit element that renders a [`TourRun`](./TourRun.md). It needs the `lit` and
`@jolly-pixel/ui` peers.

```ts
import "@jolly-pixel/lantern/element";

const element = document.createElement("jolly-lantern");
document.querySelector("jolly-scope")!.append(element);
element.run = lantern.start(basics);
```

Append it inside the page's `jolly-scope` so the theme and density apply. `editor.host` already
mounts one per editor page.

## Loading on demand

`LazyLanternElement`, exported from the root entry, keeps Lit out of the page until a tour starts:

```ts
import { Lantern, LazyLanternElement } from "@jolly-pixel/lantern";

const lazyElement = new LazyLanternElement(scope, (message) => console.warn(message));
const lantern = new Lantern({
  storage,
  present: (run) => lazyElement.present(run)
});
```

### `new LazyLanternElement(parent: HTMLElement, warn: (message: string) => void)`

`warn` receives the message when `@jolly-pixel/lantern/element` fails to load; the next
`present` tries again.

### `lazyElement.present(run: TourRun): void`

The first call imports the element entry, then appends one `jolly-lantern` to `parent`. Later
calls assign the run to that element. A run presented while the import is pending replaces the
one before it.

### `lazyElement.progress: LanternProgress`

Default `"count"`. Set before the first `present`, it applies to the element once appended; set
later, it updates that element.

### `lazyElement.presentWelcome(welcome: Welcome, signal: AbortSignal): Promise<WelcomePath | null>`

Imports the element entry, appends one `jolly-lantern-welcome` to `parent` on the first call and
asks it. It fits the `presentWelcome` option of `Lantern`. Rejects when the entry fails to load.

### `lazyElement.dispose(): void`

Removes the elements. Called while the import is pending, nothing is appended.

## Welcome dialog

`jolly-lantern-welcome` shows a [`Welcome`](./Welcome.md) in a modal `jolly-dialog` 560 px wide,
capped by the window, with no footer. The body text sits above one row per path, in the order of
`welcome.paths`. A row shows the path title, a Recommended tag on the recommended path and the
`effort` tag on one line, the path body on the next, and a chevron. The recommended row is outlined
with the accent colour. Keep path bodies to one line, about 50 characters.

- The recommended path has the focus when the dialog opens, so Enter picks it.
- A click on a row picks its path and closes the dialog.
- Escape, the close button and a click on the backdrop close it without an answer.

### `element.ask(welcome: Welcome, signal: AbortSignal): Promise<WelcomePath | null>`

Opens the dialog and resolves the picked path, or `null`. Aborting `signal` closes it with `null`.
A second `ask` while one is pending resolves the first with `null`.

## Overlay

The overlay sits in the top layer (`popover="manual"`), above floating panes and the log. It dims
the page with `--jolly-dialog-backdrop` and cuts a hole around the target, outlined with the focus
ring. The hole takes one of two shapes:

- A target at least 6 px away from every edge of the window, such as a floating toolbar, gets a
  hole 6 px larger on every side. Its corners are the target's corner radii plus 6 px.
- A target closer to an edge, such as a docked pane or the viewport, gets a hole of exactly its
  size with its own corner radii. The outline sides that fall on the window edge are cut off, so
  only the sides facing the dimmed page show.

A target that resolves to a grouped [`jolly-pane`](../../ui/docs/api/containers/pane.md) is
measured through its `chromeElement`, the `jolly-pane-group`, so the hole includes the tab that
carries its heading. The step's `enter` should show the pane, since the group displays whichever
tab is active.

While a step shows, the element measures the target once per animation frame and moves the hole
and the card when the rectangle changes, so a resized pane or a dialog that animates in stays
outlined. Between steps the hole and the card move over 200 ms; with `prefers-reduced-motion` they
jump.

The card is placed against the hole on the step's `side`, flipped when it does not fit, and
centred when the step has no target. It shows the tour title, the step counter (`3 / 7`), the
image, the step title, the body and the buttons Skip, Back (hidden on the first step) and Next
(Done on the last). While `run.offeredFollowUp` is set, an accent `Next tour: {title}` button
sits under them and takes the focus instead of Done.

A 3 px [`jolly-progress`](../../ui/docs/api/feedback/status.md#jolly-progress) runs along the card's top edge,
clipped to its corners. It fills to the counter's ratio, so it is full on the last step. When a
step's `when` changes its answer, the count changes, so the bar can move back. While the step
waits for the user, the bar shimmers. The bar is hidden from screen readers; the counter carries
the same information.

A click on the dim area does nothing: one stray click should not throw a newcomer out of the tour.

## Keys and focus

On a passive step:

- Right arrow and Enter go to the next step, Left arrow goes back, Escape skips.
- Focus moves to Next, or to the follow-up button. When the tour ends, focus returns to the element that had it before.
- The element pushes an `inputLayers` layer, so keys never reach the 3D viewport. Dismissing the
  layer, as Ctrl+K does before opening the console, skips the tour.
- The target inside the hole does not receive clicks.

The card is `role="dialog"`, labelled by the step title, and not modal: screen readers can still
reach the page.

## Interactive steps

A step with `until` waits for the user. Next reads "Waiting…" and is disabled, clicks inside the
hole reach the target, and no input layer is pushed, so the viewport receives keys and pointer
events as usual. The arrow keys and Escape are left to the page; Skip and Back still work.

## Members

### `element.run: TourRun | null`

The `present` callback of `Lantern` assigns it. The element opens on the first `step` event and
closes on `end`. A run assigned after its step showed, by an element created once the tour
started, opens the element at once.
