# Input grammar

```text
/brush.grow 2               run a command
brush.size                  print a variable
brush.size 3                set it
brush.label "main brush"    quote a value with spaces
brush.palette grass "red stone"    set a list
brush.palette ""            empty a list
?brush                      search
brush                       search, unless a variable has that name
```

- Inside quotes, `\"` and `\\` are the only escapes.
- There are no `--flag` or `key=value` forms.
- A missing, extra or invalid value is an error and nothing runs.

## Values

- `string`: as written.
- `number`: any finite number, such as `3`, `-0.5` or `1e3`.
- `boolean`: `true`, `yes`, `y`, `on`, `1` or `false`, `no`, `n`, `off`, `0`, in any case.
- `enum`: one of `enumValues`, in any case.
- `string[]`, `number[]`, `boolean[]`: items separated by spaces.

## Scope

After `/cd pixelart.keybinds`, `undo mod+u` sets `pixelart.keybinds.undo` and `/reset` runs
`/pixelart.keybinds.reset`. Names not found in the scope are read as full addresses.

`/cd ..` goes up one level and `/cd` returns to the root.

## Scripts

`/script [namespace]` opens the variables of a namespace, or of the scope, as INI text:

```ini
theme = dark

; Voxel brush
[brush]
; Brush size in voxels, from 1 to 16 <number>
size = 3
palette = grass "red stone"
```

- Root variables come first; each namespace has a section named by its full address.
- Saving writes only the edited values, as one `/revert` step. Removing a line changes nothing.
- Any invalid line blocks the save. If a variable rejects its value, the others are set back.
- Comments take a whole line, and added ones are not kept.
