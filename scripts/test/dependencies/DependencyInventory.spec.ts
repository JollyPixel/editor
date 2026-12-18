// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { DependencyInventory } from "../../dependencies/DependencyInventory.ts";
import { ROOT_DIR } from "../../workspace/root.ts";
import {
  WorkspaceProject,
  type PackageManifest
} from "../../workspace/WorkspaceProject.ts";
import { MemoryRepository } from "../helpers/MemoryRepository.ts";

// CONSTANTS
const kLicenses: Record<string, string | undefined> = {
  lit: "BSD-3-Clause",
  ws: "MIT",
  electron: "MIT",
  unlicensed: undefined,
  "@openally/emitt": "MIT"
};
const kOutdated = "DEPENDENCIES.md is out of date: run \"pnpm run inventory\"";

function inventory(
  workspaces: WorkspaceProject[],
  written?: string
): DependencyInventory {
  const installed = workspaces.flatMap(({ relativePath }) => Object.entries(kLicenses).map(
    ([name, license]) => [
      `${relativePath}/node_modules/${name}/package.json`,
      JSON.stringify({ name, license })
    ]
  ));

  return new DependencyInventory(new MemoryRepository({
    files: {
      ...Object.fromEntries(installed),
      ...written === undefined ? {} : { [DependencyInventory.fileName]: written }
    },
    workspaces
  }));
}

function workspace(
  name: string,
  manifest: Omit<PackageManifest, "name">
): WorkspaceProject {
  return new WorkspaceProject(path.join(ROOT_DIR, "packages", name), {
    name: `@jolly-pixel/${name}`,
    ...manifest
  });
}

function writtenRow(
  name: string,
  reason: string
): string {
  return `| [${name}]() | | | ${reason} |`;
}

function inventoryRows(
  workspaces: WorkspaceProject[],
  written?: string
): string[] {
  return inventory(workspaces, written)
    .toMarkdown()
    .split("\n")
    .filter((line) => line.startsWith("## ") || line.startsWith("| ["));
}

describe("DependencyInventory", () => {
  it("lists runtime and peer dependencies by name, unsorted until someone places them", () => {
    assert.deepStrictEqual(inventoryRows([
      workspace("ui", {
        dependencies: { "@openally/emitt": "1.0.0" },
        devDependencies: { lit: "3.0.0" },
        peerDependencies: { lit: "^3.0.0" }
      }),
      workspace("network", {
        dependencies: {
          ws: "8.0.0",
          lit: "3.0.0",
          unlicensed: "1.0.0",
          "@jolly-pixel/ui": "workspace:*"
        }
      })
    ]), [
      "## Unsorted",
      "| [lit](https://www.npmjs.com/package/lit) | BSD-3-Clause | network, ui |  |",
      "| [unlicensed](https://www.npmjs.com/package/unlicensed) | unknown | network |  |",
      "| [ws](https://www.npmjs.com/package/ws) | MIT | network |  |",
      "## Runtime",
      "## Authoring",
      "## Backend",
      "## Golem",
      "## Tooling",
      "## OpenAlly",
      "| [@openally/emitt](https://www.npmjs.com/package/@openally/emitt) | MIT | ui |  |"
    ]);
  });

  it("counts the workspaces of a widely used dependency", () => {
    const workspaces = Array.from("abcdefg", (name) => workspace(name, {
      dependencies: { lit: "3.0.0" }
    }));

    assert.match(inventoryRows(workspaces)[1], /\| 7 workspaces \|/);
    assert.match(inventoryRows(workspaces.slice(1))[1], /\| b, c, d, e, f, g \|/);
  });

  it("lists a development dependency only when it has a reason", () => {
    const workspaces = [
      workspace("desktop", {
        devDependencies: {
          electron: "45.0.0",
          lit: "3.0.0"
        }
      })
    ];

    assert.deepStrictEqual(
      inventoryRows(workspaces, `## Authoring\n${writtenRow("electron", "App shell")}`),
      [
        "## Runtime",
        "## Authoring",
        "| [electron](https://www.npmjs.com/package/electron) | MIT | desktop | App shell |",
        "## Backend",
        "## Golem",
        "## Tooling",
        "## OpenAlly"
      ]
    );
  });

  it("keeps a row in its section, except under an unknown heading", () => {
    const workspaces = [
      workspace("network", {
        dependencies: {
          ws: "8.0.0",
          lit: "3.0.0"
        }
      })
    ];
    const placed = inventory(workspaces, [
      "## Backend",
      writtenRow("ws", "Sockets"),
      "## Elsewhere",
      writtenRow("lit", "Elements")
    ].join("\n"));

    assert.match(placed.toMarkdown(), /## Backend\n[^#]*\[ws\][^#]*## Golem/);
    assert.match(placed.toMarkdown(), /## Unsorted\n[^#]*\[lit\][^#]*\| Elements \|\n/);
    assert.deepStrictEqual([...placed.problems()], [
      kOutdated,
      "DEPENDENCIES.md: move lit to the section it belongs to"
    ]);
  });

  it("keeps the reasons when it is written again, and drops removed dependencies", () => {
    const workspaces = [
      workspace("network", { dependencies: { ws: "8.0.0" } })
    ];
    const markdown = inventory(workspaces, [
      "## Backend",
      writtenRow("ws", "Sockets | rooms"),
      writtenRow("lit", "Elements")
    ].join("\n")).toMarkdown();

    assert.match(markdown, /\| network \| Sockets \| rooms \|\n/);
    assert.doesNotMatch(markdown, /Elements/);
    assert.deepStrictEqual(
      [...inventory(workspaces, markdown).problems()],
      []
    );
  });

  it("reports an outdated file and dependencies without a section or a reason", () => {
    const workspaces = [
      workspace("network", { dependencies: { ws: "8.0.0" } })
    ];
    const missing = [
      "DEPENDENCIES.md: move ws to the section it belongs to",
      "DEPENDENCIES.md: fill in the \"Why\" cell of ws"
    ];

    assert.deepStrictEqual(
      [...inventory(workspaces).problems()],
      [kOutdated, ...missing]
    );

    const markdown = inventory(workspaces).toMarkdown();
    assert.deepStrictEqual(
      [...inventory(workspaces, markdown).problems()],
      missing
    );
  });

  it("places our own packages without asking for a section", () => {
    const workspaces = [
      workspace("network", { dependencies: { "@openally/emitt": "1.0.0" } })
    ];

    assert.deepStrictEqual([...inventory(workspaces).problems()], [
      kOutdated,
      "DEPENDENCIES.md: fill in the \"Why\" cell of @openally/emitt"
    ]);
  });

  it("refuses a dependency that is not installed", () => {
    const broken = inventory([
      workspace("network", { dependencies: { absent: "1.0.0" } })
    ]);

    assert.throws(
      () => broken.toMarkdown(),
      { message: "absent is not installed in packages/network: run \"pnpm install\"" }
    );
  });
});
