# Theme tokens and helpers

## Tokens

Override them on a `jolly-scope` or below:

```css
jolly-scope {
  --jolly-accent-fill: #ff6600;
  --jolly-label-width: 10ch;
}
```

- Colours: `--jolly-surface`, `--jolly-text`, `--jolly-control-bg`,
  `--jolly-accent-fill`, `--jolly-danger`, `--jolly-divider`.
- Layout: `--jolly-label-width`, `--jolly-label-max-width`,
  `--jolly-field-inset-start`, `--jolly-field-inset-end`,
  `--jolly-field-label-gap`, `--jolly-folder-indent`, `--jolly-gutter-width`,
  `--jolly-dock-size`.
- Axes: `--jolly-axis-<axis>` (fill) and `--jolly-axis-<axis>-text` for `x`,
  `y`, `z` and `w`.
- Overlay motion: `--jolly-duration-enter`, `--jolly-duration-exit`,
  `--jolly-easing-overlay`, `--jolly-overlay-scale`.

## Tones

Seven hues: `coral`, `amber`, `lime`, `teal`, `sky`, `violet`, `pink`.

- `--jolly-tone-<name>`: text or icon on a surface.
- `--jolly-tone-<name>-on-fill`: text or icon on an accent fill.
- `--jolly-tone-<name>-fill`: background under white text.

### Toned areas

A `jolly-pane` or `jolly-dialog` with a `tone`, or an icon that has one,
recolours its header and the accent of its content. Inside,
`--jolly-area-tone` and `--jolly-area-fill` hold the hue.

## Styles and types

```ts
type ThemeMode = "light" | "dark" | "auto";
type Density = "compact" | "default" | "comfortable";
type ResolvedThemeMode = "light" | "dark";
```

- `THEME_MODES`, `DENSITIES`: the valid values.
- `themeStyles`: every token as a Lit `CSSResult`, to theme your own shadow
  root. `themeTokens`, `densityTokens` and `scaleTokens` are its parts.
- `ensureFontFace()`: registers the bundled Roboto Mono. `fontFaceCss` is its
  CSS.

## Reading colours for a canvas

```ts
import { resolveThemeColor } from "@jolly-pixel/ui";

context.fillStyle = resolveThemeColor(element, "--jolly-surface");
```

- `resolveThemeColor(host, name, fallback?)`: a token as a colour.
- `resolveThemeToken(host, name, fallback?)`: a token as is.
- `resolveCssColor(host, value, fallback?)`: any CSS colour, `light-dark()` and
  `var()` included.

## Following the page theme

`DocumentTheme` is for code outside an element, such as a 3D scene:

```ts
import { DocumentTheme } from "@jolly-pixel/ui";

const theme = new DocumentTheme();
scene.background = backgroundFor(theme.mode);
const stop = theme.follow((mode) => {
  scene.background = backgroundFor(mode);
});
```

`AmbientThemeController` is for a Lit element appended to `document.body`, which
inherits no scope. `jolly-dialog` already uses it.

```ts
#theme = new AmbientThemeController(this);

show(): void {
  this.#theme.follow(); // until stop() or disconnection
}
```

With an `onChange` option, it calls you with the mode instead of setting the
`theme` attribute of the element.

- `documentThemeMode(doc?)`: the page's theme, or `null` when it follows the
  system.
- `ambientThemeMode(element)`: the same for the scope around an element.
- `resolveAmbientTheme(element)`: `"light"` or `"dark"`, system included.
- `adoptAmbientTheme(element, adopted)`: sets the `theme` attribute once. Pass
  the returned mode to the next call.
