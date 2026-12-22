<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

Lit design system for the editors

## 💡 About

Lit components for building editor interfaces: fields, panels, docks, dialogs, trees and more.
The JollyPixel editors are built with it, with light and dark themes and live collaboration
included.

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm i @jolly-pixel/ui
# or
$ yarn add @jolly-pixel/ui
```

> [!IMPORTANT]
> `lit` is a peer dependency. Use one compatible copy in the application.

## 📖 Guides

- [Getting started](./docs/guides/getting-started.md)
- [Building an inspector](./docs/guides/building-an-inspector.md)
- [Hierarchy panels](./docs/guides/hierarchy-panels.md)
- [Editor layout](./docs/guides/editor-layout.md)
- [Collaboration](./docs/guides/collaboration.md)
- [Debug panels](./docs/guides/debug-panels.md)

## 📚 API

```ts
import "@jolly-pixel/ui/elements/tree";
import { Dialog } from "@jolly-pixel/ui/elements/dialog";
import type { TreeNode } from "@jolly-pixel/ui";
```

- `@jolly-pixel/ui/elements/<name>` registers `jolly-<name>` and exports its class.
- `@jolly-pixel/ui` exports the types, controllers and helpers, and registers no element.
- `@jolly-pixel/ui/facade` builds panels from JavaScript.
- `@jolly-pixel/ui/network` connects them to a `@jolly-pixel/network` room.
- `@jolly-pixel/ui/color-picker` exports the picker options, without a DOM.

### Elements

- [Field controls](./docs/api/controls/fields.md): `text`, `number`, `slider`, `spin-slider`,
  `range`, `checkbox`, `toggle`, `select`, `button-group`, `flags`, `property-row`, `separator`
- [Math fields](./docs/api/controls/math/fields.md): `vector2`, `vector3`, `vector4`, `quaternion`,
  `point2d`, `transform`
- [Colour](./docs/api/controls/color.md): `color`, `color-picker`
- [Easing](./docs/api/controls/easing.md): `easing`, `easing-editor`
- [Layer grid](./docs/api/controls/layer-grid.md): `layer-grid`
- [Reference](./docs/api/controls/reference.md): `reference`
- [Search box](./docs/api/controls/search.md): `search`
- [Buttons](./docs/api/controls/buttons.md): `button`, `tool-button`
- [Input hints](./docs/api/containers/hints.md): `controls`, `control`
- [Tree](./docs/api/tree.md): `tree`
- [Panes](./docs/api/containers/pane.md): `pane`, `pane-group`
- [Folders](./docs/api/containers/folder.md): `folder`, `show-more`, `fields`
- [Dock](./docs/api/containers/dock.md): `dock`
- [Dock layout](./docs/api/containers/dock-layout.md): `dock-layout`
- [Floating window](./docs/api/containers/floating.md): `floating`
- [Tabs](./docs/api/containers/tabs.md): `tabs`, `tab`
- [Toolbars](./docs/api/containers/toolbar.md): `toolbar`, `rail`, `rail-group`
- [Dialogs](./docs/api/containers/dialog.md): `dialog`, `showConfirm`, `showPrompt`, `FormDialog`
- [Context menu](./docs/api/containers/context-menu.md): `context-menu`
- [Notifications](./docs/api/feedback/notifications.md): `notifications`
- [Log](./docs/api/feedback/log.md): `log`
- [Status](./docs/api/feedback/status.md): `message`, `progress`, `spinner`, `loading`
- [Monitors](./docs/api/metrics/monitor.md): `monitor`, `graph`
- [Stats](./docs/api/metrics/stats.md): `stats`, `stats-board`, `figure`, `timing-table`,
  `capture-timeline`
- [Presence](./docs/api/peer/presence.md): `presence`, `presence-stack`, `avatar`
- [Icons](./docs/api/icon/icon.md): `icon`, `registerIcon`
- [Theme](./docs/api/theme/scope.md): `scope`, `theme-preferences`, `theme-control`,
  `density-control`

### Classes and helpers

- [Shared field API](./docs/api/field/shared-field-api.md)
- [`FieldBinding`](./docs/api/field/field-binding.md)
- [Lit controllers](./docs/api/core/controllers.md)
- [`PopoverController`](./docs/api/interaction/popover-controller.md)
- [Input helpers](./docs/api/interaction/input-layers.md)
- [Storage](./docs/api/core/storage.md)
- [Search](./docs/api/core/search.md)
- [Math types](./docs/api/controls/math/types.md)
- [Theme tokens](./docs/api/theme/tokens.md)
- [Peer marks and field locks](./docs/api/peer/marks.md)
- [Peer identity](./docs/api/peer/identity.md)
- [Room adapters](./docs/api/network.md)
- [Utilities](./docs/api/core/utilities.md)

### Facade

- [Panes](./docs/api/facade/pane.md)
- [Bindings](./docs/api/facade/binding.md)
- [Builders](./docs/api/facade/builders.md)

## 🖼️ Examples Gallery

Every component has a gallery entry, which is also its end to end fixture.

```bash
pnpm run dev
```

Open one example with `/?example=controls/number`, and add `&chrome=off` to hide the shell.

To add an example, put its module in `examples/scripts/examples/<group>/` and register it in that
folder's `index.ts`. Declare variants as `options` on the same page; the shell keeps them in the URL.

## Contributors Guide

Read the [contributing guide][contributing], and add tests with every feature or bug fix.

```bash
pnpm run test      # unit (node:test) and type tests
pnpm run test:e2e  # Playwright against the gallery
pnpm run lint
```

End to end specs in `test/e2e/` sit with the component they cover. Cross-component workflows go in
`scenarios/`, shared helpers in `support/`.

> [!IMPORTANT]
> `node --test` cannot import decorated components, so keep unit-test assertions in plain modules.

## License

MIT

This package embeds Roboto Mono (weight 400, latin subset), licensed under the
[Apache License 2.0][roboto-mono]. See [NOTICE](./NOTICE) for the full attribution.

<!-- Reference-style links for DRYness -->

[npm]: https://docs.npmjs.com/getting-started/what-is-npm
[yarn]: https://yarnpkg.com
[contributing]: ../../CONTRIBUTING.md
[roboto-mono]: https://github.com/googlefonts/robotomono
