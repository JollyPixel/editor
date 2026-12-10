# Lantern

`Lantern` holds the tours of one page, starts them and remembers which ones the user has seen. It
draws nothing: `present` hands each new run to whoever owns the
[`jolly-lantern`](./element.md) element.

```ts
import { LocalStorageAdapter } from "@jolly-pixel/ui";
import { Lantern } from "@jolly-pixel/lantern";

const lantern = new Lantern({
  storage: new LocalStorageAdapter(),
  present: (run) => {
    element.run = run;
  }
});
```

Inside an editor, `editor.host` creates it and passes it to `mount` as `context.lantern`. The
editor registers its tours and releases them when it is disposed:

```ts
const release = context.lantern.register(basics);
```

## Options

### `storage: StorageAdapter`

Where [`seen`](#lanternseen) reads and writes.

### `present?: (run: TourRun) => void`

Called with every run `start` creates, before its first step shows.

### `presentWelcome?: (welcome: Welcome, signal: AbortSignal) => Promise<WelcomePath | null>`

Shows the [welcome](./Welcome.md) and resolves the path the user picked, or `null` when they
closed it. `signal` aborts when the lantern stops asking, and the dialog should close then.
Without it, `showWelcome` warns and resolves `null`, so offers stay blocked until a path is picked.
[`LazyLanternElement`](./element.md#loading-on-demand) provides one.

### `suggest?: (tour: Tour) => void`

Called when `offer` meets muted offers, at most once per tour version, so the user hears about the
tour without it starting. `editor.host` shows a notification.

### `page?: Document`

Passed to each step's `enter` and `until`, and the document selector targets resolve against.
Defaults to `document`.

### `warn?: (message: string) => void`

Receives the warnings of every run, a step hook that threw or a target that was not found, and
the failure of `presentWelcome`. Defaults to `console.warn`.

### `autoStart?: boolean`

When `false`, `lantern.offer` never starts a tour and `lantern.greet` never shows the welcome.
Defaults to `true`. `editor.host` sets it to `false` under browser automation.

## Members

### `lantern.register(tour: Tour): () => void`

Makes the tour known to the console and the toolbar and emits `change`. Registering a second tour
with the same id replaces the first. The returned function releases the registration; releasing
the tour that is running interrupts it, so it is not recorded as seen.

### `lantern.tour(id: string): Tour`

The registered tour with this id. Throws `UnknownTourError` when none is registered.

### `lantern.start(tour: Tour, options?: { at?: string }): TourRun`

Starts a tour at its first step or at the step named by `at`. A tour already running is
interrupted first, and is not recorded as seen. Throws `UnknownStepError` for an unknown `at`.

Finishing or skipping a tour records it in `seen` and emits `change`. Closing the page mid-tour
records nothing.

When the tour belongs to the course of the chosen welcome path, the run's
[`followUp`](./TourRun.md#runfollowup-tour--null) is the next unseen tour of that course. A tour
finished through `run.startFollowUp()` is recorded, then its follow-up starts.

### `lantern.offer(tour: Tour): TourRun | null`

Starts the tour for someone who has not seen it yet, such as when a pane first opens. Returns
`null` and starts nothing when `autoStart` is off, another tour is running, the tour is not
registered, it is already seen, or the greeted welcome has no answer yet. When offers are
[muted](#seenmuted-boolean), it returns `null` and calls `suggest` instead, once per tour version.

Skipping an offered tour mutes offers, so one skip declines every tour. Skipping a tour started
with `start` does not.

### `lantern.greet(welcome: Welcome): () => void`

Makes the [welcome](./Welcome.md) the one of this page and emits `change`. With `autoStart` on, a
user who never answered it sees it through `showWelcome`; a user who picked a path is offered the
next unseen tour of its course, so a course resumes on the next visit.

Until the user picks a path, `offer` starts nothing. Closing the welcome records nothing: it shows
again on the next greet. The returned function releases the welcome and closes it if it is open.

### `lantern.showWelcome(): Promise<WelcomePath | null>`

Interrupts the running tour, hands the greeted welcome to `presentWelcome` and resolves the path
the user picked, or `null` when they closed it or nothing is greeted. Picking a path records it in
`seen`, emits `change` and starts the first unseen tour of its course, or its first tour when all
were seen. Picking a path without tours mutes offers; any other path unmutes them.

### `lantern.reset(): void`

Forgets every registered tour and its suggestion, unmutes offers, forgets the path picked in the
greeted welcome and emits `change`. The next greet shows the welcome again.

### `lantern.greeting: Welcome | null`

The greeted welcome.

### `lantern.current: TourRun | null`

The tour that is running, or `null`. It becomes `null` when that run ends, whatever the outcome.

### `lantern.keys: TourKeys`

Resolves the `` `{namespace.action}` `` spans of step bodies. Each namespace has one provider that
returns the labels of the keys bound to an action, first one first, or `undefined` for an action it
does not know.

```ts
type TourKeyLabels = (action: string) => readonly string[] | undefined;

class TourKeys {
  // Replaces the namespace's provider; the returned function removes it.
  provide(namespace: string, labels: TourKeyLabels): () => void;
  // "camera.forward" asks the "camera" provider for "forward".
  labels(name: string): readonly string[] | undefined;
}
```

```ts
const bound = new Map([["forward", ["W", "↑"]]]);
const release = lantern.keys.provide("camera", (action) => bound.get(action));
// A body of "`{camera.forward}` flies" now shows "W flies".
```

### `lantern.size: number`

The number of registered tours. A `Lantern` is iterable over them, in registration order.

### `lantern.dispose(): void`

Interrupts the tour that is running, closes the welcome, forgets the registrations and removes
every listener.

### Events

`lantern.on("change", listener)` and `lantern.off("change", listener)`. `change` fires on
register, on release, on greet, on reset, when a path is picked and at the end of a run.

## LanternSeen

`lantern.seen` records, per tour id, the version the user last finished or skipped. It stores the
version as a string under `jolly-pixel:lantern:<id>`, in the `StorageAdapter` it is given. It is
not synced to the project, the asset server or the other peers in a room. The editor host backs
it with the user's preferences. Only `Lantern` creates it; the package exports its type.

### `seen.has(tour: Tour): boolean`

True when the stored version is equal to or greater than `tour.version`.

### `seen.record(tour: Tour): void`

### `seen.forget(...tours: Tour[]): void`

Makes the tours unseen again and not yet suggested. `StorageAdapter` has no removal, so this
stores `"0"`. [`lantern.reset()`](#lanternreset-void) forgets every registered tour.

### `seen.muted: boolean`

True once the user skipped an offered tour or picked a welcome path without tours.
`lantern.offer` then suggests instead of starting. Stored as `"1"` under
`jolly-pixel:lantern-muted`.

### `seen.mute(): void`

### `seen.unmute(): void`

Lets `lantern.offer` start tours again.

### `seen.suggested(tour: Tour): boolean` and `seen.recordSuggestion(tour: Tour): void`

Whether `suggest` was already called for this tour version, stored under
`jolly-pixel:lantern-suggested:<id>`.

### `seen.path(welcome: Welcome): WelcomePath | null`

The path the user picked, or `null` when they never picked one for this welcome version, or the
welcome no longer has that path.

### `seen.choose(welcome: Welcome, path: WelcomePath): void`

Stores `"<version>:<path id>"` under `jolly-pixel:lantern-welcome:<id>`.

### `seen.forgetPath(welcome: Welcome): void`

Asks the welcome again on the next greet.
