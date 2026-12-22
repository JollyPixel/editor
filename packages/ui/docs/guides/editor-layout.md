# Editor layout

Arrange panes around a viewport. Users can move, group and float them, and the
layout remembers it.

## 1. Declare the layout

```html
<jolly-scope class="editor">
  <jolly-dock-layout storage-key="voxel-editor">
    <jolly-dock key="left" side="left">
      <jolly-pane key="hierarchy" heading="Hierarchy"></jolly-pane>
    </jolly-dock>
    <main class="viewport"></main>
    <jolly-dock key="right" side="right">
      <jolly-pane key="inspector" heading="Inspector"></jolly-pane>
    </jolly-dock>
  </jolly-dock-layout>
</jolly-scope>
```

```css
.editor {
  display: flex;
  height: 100vh;
}

.viewport {
  flex: 1 1 0;
  min-width: 0;
}
```

Give every dock and pane a `key`: the layout is stored under it.

## 2. Group panes as tabs

```html
<jolly-dock key="left" side="left">
  <jolly-pane-group>
    <jolly-pane key="general" heading="General"></jolly-pane>
    <jolly-pane key="blocks" heading="Blocks"></jolly-pane>
  </jolly-pane-group>
</jolly-dock>
```

## 3. Limit what users can move

```html
<jolly-dock key="status" side="bottom" drop="none">
  <jolly-pane key="log" heading="Log" locked></jolly-pane>
</jolly-dock>
```

`drop` limits what a [dock](../api/containers/dock.md) accepts, and `locked`
keeps a pane in place.

## 4. Pause hidden panes

```ts
const layout = document.querySelector("jolly-dock-layout");

layout.addEventListener("jolly-pane-visibility", (event) => {
  const { pane, visible } = event.detail;
  if (pane === "preview") {
    preview.paused = !visible;
  }
});
```

Add the listener before the layout loads, or read
`layout.paneVisible("preview")` once it has.

## 5. Add panes from code

```ts
const pane = document.createElement("jolly-pane");
pane.key = "stats";
pane.heading = "Stats";
document.querySelector("jolly-dock[key=right]").append(pane);
layout.sync();
```

## 6. Reset the layout

`layout.resetLayout()` restores the authored arrangement. Offer it as a
command, for a user who lost a pane.

## 7. Choose where state is stored

Elements with a `storage-key` use `localStorage`. Prefix the keys with your
editor's name. To store per project, pass your own
[`StorageAdapter`](../api/core/storage.md):

```ts
class ProjectStorage implements StorageAdapter {
  #inner = new LocalStorageAdapter();
  #project: string;

  constructor(project: string) {
    this.#project = project;
  }

  get(key: string): string | null {
    return this.#inner.get(`${this.#project}:${key}`);
  }

  set(key: string, value: string): void {
    this.#inner.set(`${this.#project}:${key}`, value);
  }
}
```

```ts
html`
  <jolly-dock-layout
    storage-key="voxel-editor"
    .storage=${storage}
  >...</jolly-dock-layout>
`;
```

- Set `storage` before the first render.
- Each element reads its own `storage`: pass it to panes and folders too.
