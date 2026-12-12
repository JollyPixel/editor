// Import Node.js Dependencies
import { fileURLToPath } from "node:url";

export interface DocumentedPackage {
  dir: string;
  text: string;
}

export interface PackageGroup {
  text: string;
  packages: readonly DocumentedPackage[];
}

export const CONTENT_DIR = fileURLToPath(new URL("../content", import.meta.url));

export const IGNORED_FILES: readonly string[] = [
  "CHANGELOG.md",
  "AGENTS.md",
  "CLAUDE.md",
  "SPEC.md",
  "PLAN.md"
];

export const PACKAGE_GROUPS: readonly PackageGroup[] = [
  {
    text: "Engine",
    packages: [
      { dir: "ecs", text: "ECS" },
      { dir: "backend.three", text: "Backend Three" },
      { dir: "runtime", text: "Runtime" },
      { dir: "profiler", text: "Profiler" },
      { dir: "loop", text: "Loop" },
      { dir: "controls", text: "Controls" },
      { dir: "physics", text: "Physics" },
      { dir: "physics-rapier", text: "Physics Rapier" }
    ]
  },
  {
    text: "Rendering",
    packages: [
      { dir: "three", text: "Three" },
      { dir: "voxel-renderer", text: "Voxel Renderer" },
      { dir: "pixel-draw-renderer", text: "Pixel Draw" },
      { dir: "color", text: "Color" },
      { dir: "image", text: "Image" }
    ]
  },
  {
    text: "Assets",
    packages: [
      { dir: "asset", text: "Asset" },
      { dir: "asset-source", text: "Asset Source" },
      { dir: "asset-server", text: "Asset Server" },
      { dir: "event-store", text: "Event Store" }
    ]
  },
  {
    text: "Collaboration",
    packages: [
      { dir: "network", text: "Network" },
      { dir: "history", text: "History" },
      { dir: "golem", text: "Golem" },
      { dir: "golem-kit", text: "Golem Kit" }
    ]
  },
  {
    text: "Shared",
    packages: [
      { dir: "math", text: "Math" },
      { dir: "utils", text: "Utils" }
    ]
  },
  {
    text: "Interface",
    packages: [
      { dir: "ui", text: "UI" },
      { dir: "console", text: "Console" },
      { dir: "lantern", text: "Lantern" },
      { dir: "resize-handle", text: "Resize Handle" }
    ]
  }
];

export const DOCUMENTED_PACKAGES: readonly DocumentedPackage[] = PACKAGE_GROUPS
  .flatMap((group) => group.packages);
