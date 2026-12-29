// CONSTANTS
const kRepositoryRoot = "(repository root)";
const kWorkspace = /^packages\/(?!(?:assets|editors)\/[^/]+$)(?:(?:assets|editors)\/)?[^/]+(?=\/)/;
const kGenerated = /(?:^|\/)(?:pnpm-lock\.yaml|CHANGELOG\.md)$/;
const kKinds: [suffix: RegExp, kind: string][] = [
  [/\.styles\.ts$/, "Lit styles (.styles.ts)"],
  [/\.[cm]?ts$/, "TypeScript (.ts)"],
  [/\.[cm]?js$/, "JavaScript (.js)"],
  [/\.md$/, "Markdown (.md)"],
  [/\.css$/, "CSS (.css)"],
  [/\.html$/, "HTML (.html)"],
  [/\.json$/, "JSON (.json)"],
  [/\.ya?ml$/, "YAML (.yml)"]
];
const kCategoriesInWorkspace: [path: RegExp, category: CodeCategory][] = [
  [/^(?:(?:scripts\/)?test|src\/(?:.*\/)?testing)\//, "Tests"],
  [/\.md$|^docs\//, "Docs"],
  [/^examples\//, "Examples"],
  [/^(?:bench|perf)\//, "Benchmarks"],
  [/^(?:scripts|vite)\/|^[^/]+\.(?:json|[cm]?[jt]s)$/, "Tooling"]
];
const kCategoriesInRepository: [path: RegExp, category: CodeCategory][] = [
  [/^(?!packages\/)/, "Tooling"],
  [/^packages\/editors\//, "Front"],
  [/^packages\/assets\//, "Asset formats"],
  [/^packages\/(?:gate\/src\/(?:client|pages)|desktop\/src\/renderer)\//, "Front"]
];
const kWorkspaceCategories = new Map<string, CodeCategory>([
  ["packages/ui", "Front"],
  ["packages/resize-handle", "Front"],
  ["packages/console", "Front"],
  ["packages/lantern", "Front"],
  ["packages/studio", "Front"],
  ["packages/server", "Server"],
  ["packages/accounts", "Server"],
  ["packages/gate", "Server"],
  ["packages/desktop", "Server"],
  ["packages/network", "Server"],
  ["packages/event-store", "Server"],
  ["packages/sqlite", "Server"],
  ["packages/asset-server", "Server"],
  ["packages/asset-source", "Server"],
  ["packages/golem", "Server"],
  ["packages/golem-kit", "Server"],
  ["packages/runtime", "Engine"],
  ["packages/ecs", "Engine"],
  ["packages/backend.three", "Engine"],
  ["packages/three", "Engine"],
  ["packages/loop", "Engine"],
  ["packages/controls", "Engine"],
  ["packages/scripting", "Engine"],
  ["packages/game", "Engine"],
  ["packages/physics", "Engine"],
  ["packages/physics-rapier", "Engine"],
  ["packages/physics-box3d", "Engine"],
  ["packages/voxel-renderer", "Engine"],
  ["packages/terrain-renderer", "Engine"],
  ["packages/pixel-draw-renderer", "Engine"],
  ["packages/asset", "Shared libraries"],
  ["packages/color", "Shared libraries"],
  ["packages/history", "Shared libraries"],
  ["packages/image", "Shared libraries"],
  ["packages/math", "Shared libraries"],
  ["packages/preferences", "Shared libraries"],
  ["packages/profiler", "Shared libraries"],
  ["packages/utils", "Shared libraries"],
  ["packages/bench", "Benchmarks"],
  ["packages/cdp", "Benchmarks"],
  ["packages/e2e", "Tests"]
]);

export type CodeCategory =
  | "Front"
  | "Server"
  | "Engine"
  | "Asset formats"
  | "Shared libraries"
  | "Tests"
  | "Docs"
  | "Examples"
  | "Benchmarks"
  | "Tooling"
  | "Unsorted";

export class CodeFile {
  static parse(
    path: string,
    content: string
  ): CodeFile | null {
    const kind = kKinds.find(([suffix]) => suffix.test(path))?.[1];
    if (kind === undefined || kGenerated.test(path)) {
      return null;
    }

    return new CodeFile(path, kind, content);
  }

  readonly kind: string;
  readonly category: CodeCategory;
  readonly workspace: string;
  readonly lines: number;

  private constructor(
    path: string,
    kind: string,
    content: string
  ) {
    const workspace = kWorkspace.exec(path)?.[0] ?? kRepositoryRoot;
    const inner = workspace === kRepositoryRoot ? path : path.slice(workspace.length + 1);

    this.kind = kind;
    this.category =
      kCategoriesInWorkspace.find(([location]) => location.test(inner))?.[1] ??
      kCategoriesInRepository.find(([location]) => location.test(path))?.[1] ??
      kWorkspaceCategories.get(workspace) ??
      "Unsorted";
    this.workspace = workspace;
    this.lines = content.split("\n").filter((line) => line.trim() !== "").length;
  }
}
