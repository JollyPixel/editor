// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CapabilityCatalog } from "../../src/project/CapabilityCatalog.ts";
import type { PermissionRow } from "../../src/project/permissions/PermissionRow.ts";
import { RoleRules } from "../../src/project/RoleRules.ts";
import { kindEntry } from "../helpers/assets.ts";

// CONSTANTS
const kCatalog = new CapabilityCatalog([
  kindEntry("voxelmap", "Voxel map", [".voxelmap.json"], {
    capabilities: [
      {
        name: "voxels",
        label: "Voxels",
        events: ["voxel-set", "voxels-set"]
      },
      {
        name: "layers",
        label: "Layers",
        events: ["added"]
      }
    ]
  }),
  kindEntry("text", "Text", [".md"])
]);
const kRows: ReadonlyMap<string, PermissionRow> = new Map([
  ...kCatalog.project,
  ...kCatalog.kinds.flatMap((kind) => [kind, ...kind.capabilities])
].map((row) => [row.label, row]));
const kMember = RoleRules.from({
  "*": "write"
});
const kSpectator = RoleRules.from({
  "*.$join": "write",
  "*.$presence": "write",
  "*": "read"
});

function row(
  label: string
): PermissionRow {
  const found = kRows.get(label);
  assert.ok(found, label);

  return found;
}

describe("CapabilityCatalog", () => {
  test("lists the project rights, then each kind with its declared capabilities", () => {
    assert.deepEqual(kCatalog.kinds.map(({ id }) => id), ["voxelmap", "text"]);
    assert.deepEqual([...kRows.keys()], [
      "Assets",
      "Share links",
      "Export",
      "Settings",
      "Audit",
      "Voxel map",
      "Voxels",
      "Layers",
      "Text"
    ]);
  });

  test("shows the right first-match evaluation gives, named rights ignoring wildcards", () => {
    for (const [rules, named, wildcard] of [
      [kMember, "write", "write"],
      [kSpectator, "void", "read"]
    ] as const) {
      assert.deepEqual([...kRows.values()].map((shown) => shown.rightIn(rules)), [
        wildcard,
        named,
        named,
        "void",
        "void",
        wildcard,
        wildcard,
        wildcard,
        wildcard
      ]);
    }
  });

  test("a kind its role cannot join shows none, whatever its other rules give", () => {
    const rules = RoleRules.from({
      "voxelmap.$join": "read",
      "*": "write"
    });

    assert.equal(row("Voxel map").rightIn(rules), "void");
    assert.equal(row("Voxels").reachable(rules), false);
    assert.equal(row("Voxels").reachable(kSpectator), true);
  });

  test("a capability shows the lowest right among its events, its kind mixed when they differ", () => {
    const rules = kMember.withExact({ "voxelmap.voxels-set": "read" });

    assert.deepEqual(
      ["Voxels", "Layers", "Voxel map"].map((label) => row(label).rightIn(rules)),
      ["read", "write", "mixed"]
    );
  });

  test("every row shows back the right it was set to, above any older rule", () => {
    for (const rules of [kMember, kSpectator]) {
      for (const [label, set] of kRows) {
        for (const right of set.options) {
          assert.equal(set.rightIn(set.applyTo(rules, right)), right, `${label} set to ${right}`);
        }
      }
    }
  });

  test("setting a whole kind replaces its own rules, so its capabilities follow it", () => {
    const customized = row("Voxels").applyTo(kMember.withExact({ "text.*": "void" }), "void");

    const read = row("Voxel map").applyTo(customized, "read");

    assert.deepEqual(read.toJSON(), {
      "voxelmap.$join": "write",
      "voxelmap.$presence": "write",
      "voxelmap.*": "read",
      "text.*": "void",
      "*": "write"
    });
    assert.equal(row("Voxels").rightIn(read), "read");
  });

  test("lists every key a rule can name, for the room probe", () => {
    assert.deepEqual(
      kCatalog.eventKeys.filter((key) => key.startsWith("voxelmap.")),
      ["$join", "$presence", "voxel-set", "voxels-set", "added"].map((event) => `voxelmap.${event}`)
    );
  });
});
