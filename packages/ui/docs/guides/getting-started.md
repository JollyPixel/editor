# Getting started

## 1. Import the elements

```ts
import "@jolly-pixel/ui/elements/number";
import "@jolly-pixel/ui/elements/scope";
```

Each element has its own entry point, named after its tag without `jolly-`.
Import it in the module that renders it. `@jolly-pixel/ui` registers no element:
it exports the types, the controllers and the helpers.

## 2. Add a theme scope

```html
<jolly-scope theme="dark" density="compact">
  <brush-panel></brush-panel>
</jolly-scope>
```

Elements need a [`jolly-scope`](../api/theme/scope.md) around them for their
colours and spacing. Without `theme`, it follows the system.

## 3. Render a field and write its value back

```ts
import { LitElement, html } from "lit";
import { customElement, state } from "lit/decorators.js";
import type { JollyChangeDetail } from "@jolly-pixel/ui";

@customElement("brush-panel")
export class BrushPanel extends LitElement {
  @state()
  declare size: number;

  constructor() {
    super();
    this.size = 4;
  }

  override render() {
    return html`
      <jolly-number
        label="Size"
        min="1"
        max="64"
        .value=${this.size}
        @jolly-change=${this.#onSize}
      ></jolly-number>
    `;
  }

  #onSize = (event: CustomEvent<JollyChangeDetail<number>>) => {
    this.size = event.detail.value;
  };
}
```

- `value` is a property: bind it with `.value`.
- Fields never keep an edit. Write it back, or the next render shows the old
  value.
- `jolly-input` is an edit in progress, `jolly-change` a committed one.

## 4. Let users pick the theme

```html
<jolly-theme-preferences
  layout="stack"
  storage-key="voxel-editor:appearance"
></jolly-theme-preferences>
```

It applies to the nearest `jolly-scope` and is stored. To change colours or
read them from a canvas, see [Theme tokens](../api/theme/tokens.md).

## Next

- [Building an inspector](./building-an-inspector.md)
- [Hierarchy panels](./hierarchy-panels.md)
- [Editor layout](./editor-layout.md)
- [Debug panels](./debug-panels.md): panels from JavaScript, no template
- [Collaboration](./collaboration.md)
