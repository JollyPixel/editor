# Lit controllers

For Lit elements of your own, from the root entry point.
[`FieldBinding`](../field/field-binding.md) and
[`PopoverController`](../interaction/popover-controller.md) have their own page.

## `SubscriptionController`

Keeps an element subscribed to a source while it is connected.

```ts
import { SubscriptionController } from "@jolly-pixel/ui";

#layers = new SubscriptionController<LayerStore>(this, (layers) => [
  layers.subscribe("change", () => this.requestUpdate())
]);

protected override willUpdate(changed: PropertyValues<this>): void {
  if (changed.has("layers")) {
    this.#layers.attach(this.layers);
  }
}
```

```ts
new SubscriptionController<TSource>(
  host: ReactiveControllerHost,
  // Returns the functions that unsubscribe.
  subscribe?: (source: TSource) => Iterable<() => void>
)

interface SubscriptionController<TSource> {
  readonly current: TSource | null; // null before attach()
  readonly attached: TSource; // throws before attach()
  attach(source: TSource): void; // then renders the host
}
```

`attach()` with the same source subscribes again.

## `FrameUpdateController`

Renders an element at most once per animation frame, for a value that changes
all the time.

```ts
import { FrameUpdateController } from "@jolly-pixel/ui";

#frames = new FrameUpdateController(this);

onTimeChange(): void {
  this.#frames.schedule();
}
```

Nothing renders while the element is disconnected. An update scheduled before or
during that time runs once it reconnects.

## `LazyTemplate`

Loads the elements of a template on first use, such as a dialog.

```ts
import { LazyTemplate } from "@jolly-pixel/ui";

#dialogs = new LazyTemplate(
  this,
  () => import("./BlockEditDialog.ts")
);

override render() {
  return html`
    <button @click=${this.#edit}>Edit</button>
    ${this.#dialogs.render(() => html`
      <block-edit-dialog></block-edit-dialog>
    `)}
  `;
}

readonly #edit = async(): Promise<void> => {
  const dialog = await this.#dialogs.query("block-edit-dialog");
  await dialog.open();
};
```

- `render(template)`: nothing until the module is loaded.
- `ready()`: loads the module and waits for the render.
- `query(tag)`: `ready()`, then the element. Rejects when there is none.
- A failed load rejects, and the next call tries again.
- Import the element class with `import type`, or it loads with the host.
