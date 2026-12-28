# Repository instructions

`pnpm run lint` and `pnpm run typecheck` enforce formatting, imports, naming
prefixes, comments, changesets, file casing, test placement and package
boundaries; their messages say how to fix a violation. This file keeps what
they cannot check.

## Workflow

- Use pnpm exclusively. Never run npm or yarn.
- Do not create commits unless explicitly requested. When committing add no `Co-Authored-By`, AI attribution, or similar trailers.

## Code

- Name types and classes `PascalCase`, type parameters `TPascalCase`,
  exported constants `ALL_CAPS`, and file-local constants `kPascalCase` under
  a `// CONSTANTS` header below the imports.
- Name APIs after their intent (`applyDelta`, `fitsWithin`), not their
  implementation. Use a getter/setter pair when a member reads as a property;
  otherwise name the method after what it does (`copySizeTo`, `toBox3`).
- Model domain concepts with small, preferably immutable value objects that
  own their invariants, validation and normalization. Copy mutable inputs at
  boundaries and return copies rather than internal state.
- Use `type` for unions and mapped types and `interface` for extendable object
  shapes. Avoid unnecessary casts and inline object types; expand non-trivial
  object literals one property per line.
- Take `Iterable<T>` when a caller only traverses, `Array<T>` when it needs
  length, indexing or mutation; return `IterableIterator<T>` for lazy
  iteration.
- Write no comments. Document units, defaults, mutability, bounds and failure
  behavior in the package's `docs/*.md` (public API), internals in
  `ARCHITECTURE.md`, and bench or test-harness rationale in the README.
- Write the `docs/` of an engine package for someone making a game: what they
  call and what happens. APIs that only editors, backends or other packages call
  go in `docs/internals/`, which the studio's Docs tab leaves out.

## Public API changes

- Update the Markdown API documentation under the package's `docs/`.
- Write one changeset per piece of work, listing every published package it
  changes, and `@jolly-pixel/desktop` when it changes the desktop app. Write
  it for someone upgrading: what they can now do, what behaves differently,
  or what they must change, in one or two sentences. Leave out internal
  classes, files, algorithms, refactors, performance numbers and tests. For a
  breaking change, add one sentence saying what to change.
  Right size: "Add a `"uv"` mode to `PixelArtCanvas` for placing, moving and
  deleting UV regions, with undo/redo."

## Tests and validation

- Add or update deterministic tests for behavior changes: `node:test` with
  `happy-dom` for the DOM, `tstyche` for types.
- Add an e2e test, built on `@jolly-pixel/e2e`, only when a unit or
  `happy-dom` test cannot cover the behavior (real browser rendering, WebGL,
  cross-page or network flows), and tell the user that reason first.
- Workspaces load their dependencies from `dist/`. After changing a workspace,
  run `pnpm run build` in it before validating consumers. After switching
  branches, or when a consumer fails on a missing export, run
  `pnpm --filter "<package>^..." run build`.
- Run the package tests with `NODE_OPTIONS=--test-reporter=dot` (it prints
  only failures), then `pnpm run typecheck` and `pnpm run lint`. After
  changing Markdown under `packages/**`, run `pnpm run docs:build`.

## Windows

- To force a clean build, delete `tsconfig.tsbuildinfo` along with `dist/`, or
  `tsrs -b` emits nothing.
- Put a `git worktree` at a short path such as `D:/jpb`: deeper paths exceed
  the Windows path limit during `pnpm install`.
