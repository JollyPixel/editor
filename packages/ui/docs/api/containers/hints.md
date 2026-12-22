# Input hints

## `jolly-controls`

Places a card of `jolly-control` hints over a scene.

```html
<div class="scene">
  <jolly-controls position="bottom-left" heading="Controls">
    <jolly-control description="Jump"><kbd>Space</kbd></jolly-control>
    <jolly-control description="Sprint" details="Hold to run faster">
      <kbd>Shift</kbd>
    </jolly-control>
  </jolly-controls>
</div>
```

```ts
interface Controls {
  position: ControlsPosition; // default "bottom-left"
  maxEntriesPerRow: number; // attribute max-entries-per-row, default 3
  heading: string;
}
```

- `position` goes from `top-left` to `bottom-right`, `middle` included.
- The scene needs a CSS `position`, such as `relative`.

## `jolly-control`

One hint of the card. The default slot takes one or more `kbd` elements.

```ts
interface Control {
  description: string;
  details: string; // text behind an information button
}
```
