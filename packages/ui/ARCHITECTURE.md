# UI architecture

`src/` folders import downward only. Lint enforces the order.

```mermaid
flowchart TB
    Facade["facade"] --> Containers["containers, metrics"]
    Containers --> Controls["controls"]
    Containers --> Tree["tree"]
    Controls --> Field["field"]
    Field --> Shared["interaction, peer, feedback"]
    Tree --> Shared
    Network["network"] --> Shared
    Shared --> Theme["theme"]
    Theme --> Base["core, icon"]
```

| Folder | Holds |
|---|---|
| `elements/` | one public entry per element, named after its tag |
| `facade/` | panels built from JavaScript |
| `network/` | the only folder that imports `@jolly-pixel/network` |
| `containers/` | panes, docks, dialogs, menus, tabs, toolbars, key hints |
| `metrics/` | monitors and profiler stats |
| `controls/` | inputs and buttons, one folder per family |
| `tree/` | `jolly-tree` |
| `field/` | `JollyField` and what every field shares |
| `peer/` | peers, avatars, presence, field locks |
| `feedback/` | messages, progress, logs, notifications |
| `interaction/` | drag, scrub, focus, popovers, input layers |
| `theme/` | tokens, shared styles, `jolly-scope` |
| `icon/` | `jolly-icon` and its registry |
| `core/` | DOM, geometry, numbers, search and storage helpers |

- A widget's logic lives beside its element: `controls/color/` holds the picker
  and its colour channels.
- The root `index.ts` registers no element.
- `test/` and `test/e2e/` follow the same folders.
