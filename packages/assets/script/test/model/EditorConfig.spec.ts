// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { resolveEditorConfig } from "#src/model/EditorConfig.ts";
import { TextFormat } from "#src/model/TextFormat.ts";

type Settings = [style: string, indentSize: number, tabWidth: number, lineEnding: string | null];

// CONSTANTS
const kEncoder = new TextEncoder();
const kDefault: Settings = ["space", 2, 2, null];
const kCases: Array<[title: string, files: Record<string, string>, expected: Record<string, Settings>]> = [
  [
    "matches a section without a slash at any depth, and one with a slash from its file",
    { ".editorconfig": "[*.ts]\nindent_size = 4\n[scripts/*.js]\nindent_size = 8" },
    {
      "deep/nested/player.ts": ["space", 4, 4, null],
      "README.md": kDefault,
      "scripts/player.js": ["space", 8, 8, null],
      "lib/scripts/player.js": kDefault
    }
  ],
  [
    "matches a section of a nested file from that file's folder",
    { "scripts/.editorconfig": "[/player.ts]\nindent_size = 8" },
    {
      "scripts/player.ts": ["space", 8, 8, null],
      "scripts/ai/player.ts": kDefault
    }
  ],
  [
    "lets a closer file override a farther one",
    {
      ".editorconfig": "[*]\nindent_size = 2\nend_of_line = crlf",
      "scripts/.editorconfig": "[*]\nindent_size = 4"
    },
    { "scripts/player.ts": ["space", 4, 4, "\r\n"] }
  ],
  [
    "stops looking above a root = true file",
    {
      ".editorconfig": "[*]\nend_of_line = crlf",
      "scripts/.editorconfig": "root = true\n[*]\nindent_size = 4"
    },
    { "scripts/player.ts": ["space", 4, 4, null] }
  ],
  [
    "drops a property set to unset",
    { ".editorconfig": "[*]\nindent_size = 4\n[*.ts]\nindent_size = unset" },
    { "player.ts": kDefault }
  ],
  [
    "takes tab_width for indent_size = tab",
    { ".editorconfig": "[*]\nindent_size = tab\ntab_width = 8\n[*.js]\nindent_style = tab" },
    {
      "player.ts": ["space", 8, 8, null],
      "player.js": ["tab", 8, 8, null]
    }
  ],
  [
    "reads keys and values in any case and skips comments and other lines",
    { ".editorconfig": "# tabs\n; everywhere\n[*]\nnonsense\nIndent_Style = Tab\nEND_OF_LINE = CRLF" },
    { "player.ts": ["tab", 2, 2, "\r\n"] }
  ],
  [
    "ignores widths outside 1 to 16",
    { ".editorconfig": "[*]\nindent_size = 0\ntab_width = 99" },
    { "player.ts": kDefault }
  ],
  [
    "expands negated brackets and numeric ranges of at most 1000 numbers",
    {
      ".editorconfig": "[level{1..12}.ts]\nindent_size = 4\n[[!l]*.ts]\nindent_size = 8\n" +
        "[level{13..1013}.ts]\nindent_size = 6"
    },
    {
      "level12.ts": ["space", 4, 4, null],
      "level13.ts": kDefault,
      "main.ts": ["space", 8, 8, null]
    }
  ]
];

describe("resolveEditorConfig", () => {
  for (const [title, files, expected] of kCases) {
    test(title, async() => {
      for (const [path, settings] of Object.entries(expected)) {
        const { format, lineEnding } = await resolveEditorConfig(
          path,
          (file) => Promise.resolve(Object.hasOwn(files, file) ? kEncoder.encode(files[file]) : null)
        );
        const { indentStyle, indentSize, tabWidth } = format.toJSON();

        assert.deepEqual([indentStyle, indentSize, tabWidth, lineEnding], settings, path);
      }
    });
  }
});

test("TextFormat refuses an indent width outside 1 to 16", () => {
  for (const width of [0, 17, 2.5]) {
    assert.throws(() => new TextFormat({ indentSize: width }), RangeError);
    assert.throws(() => new TextFormat({ tabWidth: width }), RangeError);
  }
});
