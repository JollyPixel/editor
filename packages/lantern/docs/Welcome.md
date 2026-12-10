# Welcome

A `Welcome` is the introduction of one editor: a title, a short text and the paths the user can
pick to start. Each path lists the tours it runs, in order; a path without tours lets the user
explore on their own. The constructor checks the declaration and throws a `WelcomeDefinitionError`
on the first broken field.

```ts
import { Welcome } from "@jolly-pixel/lantern";

export const welcome = new Welcome({
  id: "voxel-map.welcome",
  version: 1,
  title: "Welcome to the voxel map editor",
  body: "A voxel map is built from blocks placed on layers.\n\nHow do you want to start?",
  recommended: "quick",
  paths: [
    {
      id: "quick",
      title: "Quick start",
      effort: "About 1 minute",
      body: "Moving around, building and the tools.",
      tours: [basics]
    },
    {
      id: "full",
      title: "Full course",
      effort: "3 tours",
      body: "Every tour, from your first block to painting.",
      tours: [basics, firstBlock, painting]
    },
    {
      id: "explore",
      title: "Explore on my own",
      body: "No tour now. Panels tell you when they have one.",
      tours: []
    }
  ]
});
```

An editor hands it to [`lantern.greet`](./Lantern.md#lanterngreetwelcome-welcome---void) once it
is ready.

## Welcome

### `new Welcome(options: WelcomeOptions)`

- `id`: a dotted identifier, unique on the page. [`LanternSeen`](./Lantern.md#lanternseen) stores
  the chosen path under it.
- `version`: a positive integer. Raising it asks every user again, including those who already
  picked a path.
- `title`: the dialog heading.
- `body`: plain text, read like a [step body](./Tour.md#title-string-and-body-string): a blank
  line starts a paragraph and a `` `backtick` `` span renders as `<kbd>`.
- `paths`: at least one `WelcomePathOptions`. Path ids are unique.
- `recommended`: the id of the path the dialog marks and focuses. Defaults to the first path.

### `welcome.paths: readonly WelcomePath[]`

The parsed paths, frozen, with `effort` set to `null` when omitted. A `Welcome` is also iterable
over them.

### `welcome.recommended: WelcomePath`

### `welcome.path(id: string): WelcomePath | null`

## Paths

### `id: string`, `title: string` and `body: string`

The body is plain text shown under the title.

### `effort?: string`

A short label shown as a tag, such as `"About 1 minute"` or `"7 tours"`.

### `tours: readonly Tour[]`

The course of the path, in order, each tour at most once. Picking the path starts its first unseen
tour. While the path is chosen, a tour of the course offers the next unseen one on its last step.
A path with no tours mutes offers.

## Errors

### `WelcomeDefinitionError`

Thrown by `new Welcome()`. `welcomeId` and `field` name the broken part, for example
`paths[1].title` or `recommended`.
