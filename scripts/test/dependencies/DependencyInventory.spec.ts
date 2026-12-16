// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  after,
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  DependencyInventory,
  type DependentWorkspace
} from "../../dependencies/DependencyInventory.ts";

// CONSTANTS
const kRoot = fs.mkdtempSync(path.join(os.tmpdir(), "dependency-inventory-"));
const kOutdated = "DEPENDENCIES.md is out of date: run \"pnpm run inventory\"";

function installPackage(
  name: string,
  license?: string
): void {
  const directory = path.join(kRoot, "node_modules", name);
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(
    path.join(directory, "package.json"),
    JSON.stringify({ name, license })
  );
}

function workspace(
  name: string,
  manifest: Omit<DependentWorkspace["manifest"], "name">
): DependentWorkspace {
  return {
    directory: kRoot,
    manifest: {
      name: `@jolly-pixel/${name}`,
      ...manifest
    }
  };
}

function writtenRow(
  name: string,
  reason: string
): string {
  return `| [${name}]() | | | ${reason} |`;
}

function inventoryRows(
  workspaces: DependentWorkspace[],
  written = ""
): string[] {
  return new DependencyInventory(workspaces, written)
    .toMarkdown()
    .split("\n")
    .filter((line) => line.startsWith("## ") || line.startsWith("| ["));
}

describe("DependencyInventory", () => {
  installPackage("lit", "BSD-3-Clause");
  installPackage("ws", "MIT");
  installPackage("electron", "MIT");
  installPackage("unlicensed");
  installPackage("@openally/emitt", "MIT");

  after(() => {
    fs.rmSync(kRoot, { recursive: true });
  });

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
    const inventory = new DependencyInventory(workspaces, [
      "## Backend",
      writtenRow("ws", "Sockets"),
      "## Elsewhere",
      writtenRow("lit", "Elements")
    ].join("\n"));

    assert.match(inventory.toMarkdown(), /## Backend\n[^#]*\[ws\][^#]*## Golem/);
    assert.match(inventory.toMarkdown(), /## Unsorted\n[^#]*\[lit\][^#]*\| Elements \|\n/);
    assert.deepStrictEqual([...inventory.problems()], [
      kOutdated,
      "DEPENDENCIES.md: move lit to the section it belongs to"
    ]);
  });

  it("keeps the reasons when it is written again, and drops removed dependencies", () => {
    const workspaces = [
      workspace("network", { dependencies: { ws: "8.0.0" } })
    ];
    const markdown = new DependencyInventory(workspaces, [
      "## Backend",
      writtenRow("ws", "Sockets | rooms"),
      writtenRow("lit", "Elements")
    ].join("\r\n")).toMarkdown();

    assert.match(markdown, /\| network \| Sockets \| rooms \|\n/);
    assert.doesNotMatch(markdown, /Elements/);
    assert.deepStrictEqual(
      [...new DependencyInventory(workspaces, markdown.replaceAll("\n", "\r\n")).problems()],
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
      [...new DependencyInventory(workspaces, "").problems()],
      [kOutdated, ...missing]
    );

    const markdown = new DependencyInventory(workspaces, "").toMarkdown();
    assert.deepStrictEqual(
      [...new DependencyInventory(workspaces, markdown).problems()],
      missing
    );
  });

  it("refuses a dependency that is not installed", () => {
    const inventory = new DependencyInventory([
      workspace("network", { dependencies: { absent: "1.0.0" } })
    ], "");

    assert.throws(() => inventory.toMarkdown(), /absent is not installed in .*pnpm install/);
  });
});
