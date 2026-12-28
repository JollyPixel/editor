// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

// Import Third-party Dependencies
import type { DefaultTheme } from "vitepress";

// Import Internal Dependencies
import { CONTENT_DIR, IGNORED_FILES } from "./packages.mts";

// CONSTANTS
const kTitleOverrides = new Map([
  ["api", "API"],
  ["adr", "ADR"],
  ["ui", "UI"],
  ["uv", "UV"],
  ["dom", "DOM"]
]);

const kRootTitles = new Map([
  ["README.md", "Introduction"],
  ["BENCHMARK.md", "Benchmarks"]
]);

const kSectionWeight = new Map([
  ["guides", 0],
  ["concepts", 10],
  ["api", 20],
  ["internals", 80],
  ["adr", 90]
]);

export interface DocPage {
  title: string;
  route: string;
  file: string;
}

export interface PackageSidebar {
  items: DefaultTheme.SidebarItem[];
  pages: DocPage[];
}

export function sidebarForPackage(
  packageName: string
): PackageSidebar {
  const packageDir = path.join(CONTENT_DIR, packageName);
  const docsDir = path.join(packageDir, "docs");
  const pages: DocPage[] = [];

  const rootItems = markdownFiles(packageDir).map((file) => pageItem(file, rootTitle(file), pages));
  const items = fs.existsSync(docsDir) ?
    [...rootItems, ...walk(docsDir, 0, pages)] :
    rootItems;

  return { items, pages };
}

function walk(
  directory: string,
  depth: number,
  pages: DocPage[]
): DefaultTheme.SidebarItem[] {
  const files = markdownFiles(directory).map((file) => pageItem(file, readTitle(file), pages));

  const sections = fs.readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => {
      const weight = (kSectionWeight.get(a.name) ?? 50) - (kSectionWeight.get(b.name) ?? 50);

      return weight === 0 ? a.name.localeCompare(b.name) : weight;
    })
    .flatMap((entry): DefaultTheme.SidebarItem[] => {
      const items = walk(path.join(directory, entry.name), depth + 1, pages);
      if (items.length === 0) {
        return [];
      }

      return [{
        text: titleize(entry.name),
        collapsed: depth > 0,
        items
      }];
    });

  return [...files, ...sections];
}

function markdownFiles(
  directory: string
): string[] {
  return fs.readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && !IGNORED_FILES.includes(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => {
      if (isIndexFile(a) !== isIndexFile(b)) {
        return isIndexFile(a) ? -1 : 1;
      }

      return a.localeCompare(b);
    })
    .map((name) => path.join(directory, name));
}

function pageItem(
  file: string,
  title: string,
  pages: DocPage[]
): DefaultTheme.SidebarItem {
  const route = path
    .relative(CONTENT_DIR, file)
    .split(path.sep)
    .join("/")
    .slice(0, -".md".length);
  pages.push({ title, route, file });

  return { text: title, link: `/${route}` };
}

function isIndexFile(
  name: string
): boolean {
  return name === "index.md" || name === "README.md";
}

function rootTitle(
  file: string
): string {
  const name = path.basename(file);

  return kRootTitles.get(name) ?? titleize(path.basename(name, ".md").toLowerCase());
}

function readTitle(
  file: string
): string {
  const heading = /^#\s+(.+)$/m.exec(fs.readFileSync(file, "utf8"));
  if (heading) {
    return heading[1].replace(/`/g, "").trim();
  }

  return titleize(path.basename(file, ".md"));
}

function titleize(
  slug: string
): string {
  const override = kTitleOverrides.get(slug.toLowerCase());
  if (override) {
    return override;
  }

  return slug
    .split(/[-_]/g)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
