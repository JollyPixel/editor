// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

// Import Internal Dependencies
import { repositoryFiles } from "../workspace/repositoryFiles.ts";
import { ROOT_DIR } from "../workspace/root.ts";
import { CodeFile } from "./CodeFile.ts";
import { LineTally } from "./LineTally.ts";

// CONSTANTS
const kTopWorkspaces = 20;
const kBarWidth = 30;
const kLabelWidth = 34;
const kCellWidth = 10;

const { values } = parseArgs({
  options: {
    all: {
      type: "boolean",
      default: false
    }
  }
});

const files = repositoryFiles({ untracked: true })
  .filter((file) => fs.existsSync(path.join(ROOT_DIR, file)))
  .map((file) => CodeFile.parse(file, fs.readFileSync(path.join(ROOT_DIR, file), "utf8")))
  .filter((file) => file !== null);
const repository = new LineTally(files);

console.log(`${format(repository.lines)} non-blank lines in ${format(repository.files)} files`);
console.log("Lockfiles, changelogs, binaries and git-ignored files are left out.");

for (const [title, property] of [["By kind", "kind"], ["By category", "category"]] as const) {
  console.log(`\n${row(title, ["Files", "Lines", "%"])}`);
  for (const [name, tally] of repository.by(property)) {
    const share = tally.lines / repository.lines;
    const bar = "█".repeat(Math.round(share * kBarWidth));
    const cells = [format(tally.files), format(tally.lines), (share * 100).toFixed(1)];
    console.log(`${row(name, cells)}  ${bar}`.trimEnd());
  }
}

const workspaces = [...repository.by("workspace")];
const shown = values.all ? workspaces : workspaces.slice(0, kTopWorkspaces);
console.log(`\n${row("By workspace", ["Total", "Tests", "Docs", "Rest"])}`);
for (const [name, tally] of shown) {
  const categories = tally.by("category");
  const tests = categories.get("Tests")?.lines ?? 0;
  const docs = categories.get("Docs")?.lines ?? 0;
  console.log(row(name, [tally.lines, tests, docs, tally.lines - tests - docs].map(format)));
}
if (shown.length < workspaces.length) {
  console.log(`${workspaces.length - shown.length} smaller workspaces hidden, show them with --all`);
}

function row(
  label: string,
  cells: string[]
): string {
  return label.padEnd(kLabelWidth) + cells.map((cell) => cell.padStart(kCellWidth)).join("");
}

function format(
  value: number
): string {
  return value.toLocaleString("en-US");
}
