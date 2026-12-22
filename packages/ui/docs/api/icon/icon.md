# Icons

## `jolly-icon`

```html
<jolly-icon name="search"></jolly-icon>
<jolly-icon name="close" label="Close panel"></jolly-icon>
```

```ts
interface Icon {
  name: IconName;
  label: string; // empty: decorative
  tone: IconTone | ""; // default: the registered tone
  onFill: boolean; // attribute on-fill, over an accent fill
}
```

- `--jolly-icon-size`: default `16px`.
- `--jolly-icon-tone-rest`: how much tone shows at rest, default `55%`.
- `--jolly-icon-tone-engaged`: on hover or selection, default `100%`.
- `--jolly-icon-tone-strength`: the current amount.
- `--jolly-icon-ink-strength`: tint of the strokes, default `0%`.

## Built-in names

`chevron`, `settings`, `close`, `plus`, `revert`, `drag`, `lock`, `eye`,
`search`, `folder`, `check`, `info`, `warning`, `error`, `trash`, `eyedropper`,
`undo`, `redo`, `duplicate`, `pencil`, `play`, `pause`, `stop`, `record`,
`loop`, `import`, `export`, `more`, `pop-out` and `pop-in`.

## Registering icons

```ts
import { svg } from "lit";
import { registerIcon } from "@jolly-pixel/ui";

registerIcon("cube", svg`
  <path class="tone-fill" d="m12 3 7 4v8l-7 4-7-4V7l7-4Z" />
  <path
    d="m12 3 7 4v8l-7 4-7-4V7l7-4Z"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
  />
`, { tone: "violet" });
```

```ts
registerIcon(
  name: string,
  glyph: SVGTemplateResult | string,
  options?: RegisterIconOptions
): void;

interface RegisterIconOptions {
  tone?: IconTone;
  viewBox?: string; // default "0 0 24 24"
}
```

- Register an icon before rendering it: existing `jolly-icon` elements do not
  update.
- Registering an existing name replaces it, built-ins included.
- A string glyph is not sanitized: pass trusted markup only.
- `currentColor` follows the text colour. Three classes use the tone:
  `tone-fill` fills a shape, `tone-wash` fills it faintly, `tone-ink` tints a
  stroke.
- For a full-colour illustration, use literal colours, its own `viewBox` and no
  tone.

## Reading the registry

- `hasIcon(name)`
- `getIcon(name)`: the glyph as a Lit SVG template, or `null`.
- `iconViewBox(name)`
- `iconTone(name)`: the tone or `null`.
- `isIconTone(value)`, `ICON_TONES`
