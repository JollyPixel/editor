# `FieldBinding`

Binds a field in a Lit template to one value of your model.

```ts
import { FieldBinding } from "@jolly-pixel/ui";

#radius = new FieldBinding<number>(this, {
  read: () => this.scene.skyRadius,
  write: (value, last) => {
    this.scene.skyRadius = value;
    if (last) {
      this.scene.save();
    }
  }
});

override render() {
  return html`
    <jolly-slider
      label="Sky radius"
      .value=${this.#radius.value}
      @jolly-input=${this.#radius.input}
      @jolly-change=${this.#radius.commit}
    ></jolly-slider>
  `;
}
```

```ts
new FieldBinding<TValue>(
  host: ReactiveControllerHost,
  source: FieldSource<TValue>
)

interface FieldSource<TValue> {
  read(): TValue; // called on every render
  write(value: TValue, last: boolean): void; // then renders the host
}

interface FieldBinding<TValue> {
  readonly value: TValue;
  input: (event: Event) => void; // calls write with last false
  commit: (event: Event) => void; // calls write with last true
}
```

- Bind `commit` alone when only the committed edit matters.
- For a vector, `read()` must return a new object, not the bound one.

See [Building an inspector](../../guides/building-an-inspector.md).
