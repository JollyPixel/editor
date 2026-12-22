# Building an inspector

Edit the properties of a selected object.

## 1. Bind a field to the model

```ts
import { LitElement, html, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
import { FieldBinding } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/slider";

@customElement("light-inspector")
export class LightInspector extends LitElement {
  @property({ attribute: false })
  declare light: Light | null;

  #intensity = new FieldBinding<number>(this, {
    read: () => this.light?.intensity ?? 0,
    write: (value) => {
      this.light?.setIntensity(value);
    }
  });

  constructor() {
    super();
    this.light = null;
  }

  override render() {
    if (this.light === null) {
      return nothing;
    }

    return html`
      <jolly-slider
        label="Intensity"
        min="0"
        max="10"
        step="0.1"
        .value=${this.#intensity.value}
        @jolly-input=${this.#intensity.input}
        @jolly-change=${this.#intensity.commit}
      ></jolly-slider>
    `;
  }
}
```

[Field controls](../api/controls/fields.md) and
[Math fields](../api/controls/math/fields.md) list the other elements.

## 2. Follow changes made elsewhere

An undo or a peer can change the model too. Subscribe the element, so it
renders again:

```ts
import { SubscriptionController } from "@jolly-pixel/ui";

#light = new SubscriptionController<Light | null>(this, (light) => {
  if (light === null) {
    return [];
  }

  return [
    light.subscribe("change", () => this.requestUpdate())
  ];
});

protected override willUpdate(changed: PropertyValues<this>): void {
  if (changed.has("light")) {
    this.#light.attach(this.light);
  }
}
```

## 3. Preview, then commit once

A drag emits many `jolly-input` and one `jolly-change`. `write` gets `last` to
tell them apart. Preview the first ones, and record one undo step at the end:

```ts
#opacity = new FieldBinding<number>(this, {
  read: () => this.layer.preview?.opacity ?? this.layer.opacity,
  write: (value, last) => {
    if (!last) {
      this.layer.preview = { opacity: value };

      return;
    }

    this.layer.preview = null;
    if (value !== this.layer.opacity) {
      this.history.execute(
        new SetLayerOpacity(this.layer.id, value)
      );
    }
  }
});
```

A commit can carry the value the model already has: compare before recording.

## 4. Bind a vector

```ts
#position = new FieldBinding<Vec3Like>(this, {
  read: () => {
    const { x, y, z } = this.light.position;

    return { x, y, z };
  },
  write: (value) => {
    this.light.moveTo(value);
  }
});
```

Return a copy from `read()`: the field cannot see changes to a mutated vector.

## 5. Show a multi-selection

Return `Mixed` when the selected objects differ:

```ts
import {
  FieldBinding,
  Mixed,
  type FieldValue
} from "@jolly-pixel/ui";

#intensity = new FieldBinding<FieldValue<number>>(this, {
  read: () => {
    const [first, ...rest] = this.selection;

    return rest.every((light) => light.intensity === first.intensity) ?
      first.intensity :
      Mixed;
  },
  write: (value) => {
    if (value === Mixed) {
      return;
    }
    for (const light of this.selection) {
      light.setIntensity(value);
    }
  }
});
```

In a vector field, each axis can be `Mixed`: write the other axes only.

## 6. Lay out the rows

```html
<jolly-folder label="Shadows" storage-key="light:shadows">
  <jolly-checkbox label="Cast"></jolly-checkbox>
  <jolly-separator label="Bias"></jolly-separator>
  <jolly-number label="Normal"></jolly-number>
</jolly-folder>
```

```css
light-inspector {
  --jolly-label-width: 10ch;
}
```

- `--jolly-label-width` aligns the values.
- `.default=${value}` on a field adds a revert button.
- [`jolly-show-more`](../api/containers/folder.md#jolly-show-more) shortens a
  long folder.
