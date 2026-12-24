// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AuditAccountActivity } from "@jolly-pixel/server";

// Import Internal Dependencies
import { AuditRowText } from "../../src/audit/AuditRowText.ts";
import { auditRow } from "../helpers/auditRow.ts";

// CONSTANTS
const kForest = {
  id: "asset-1",
  path: "levels/forest"
};

function lines(
  fields: Parameters<typeof auditRow>[0]
): string[] {
  const { action, detail, facts } = new AuditRowText(auditRow(fields));

  return [
    detail === null ? action : `${action} — ${detail}`,
    ...facts.map((fact) => `${fact.label}: ${fact.value}`)
  ];
}

describe("AuditRowText", () => {
  test("describes an edit run with its length", () => {
    const run = {
      type: "edits",
      asset: kForest,
      count: 18,
      from: 0,
      to: 42 * 60_000,
      versions: { from: "history/1", to: "history/2" },
      summary: "214 voxels placed"
    } as const;

    assert.deepEqual(lines(run), [
      "edited levels/forest — 18 changes over 42 min: 214 voxels placed",
      "Asset: levels/forest",
      "Changes: 18 changes over 42 min",
      "Summary: 214 voxels placed",
      "Versions: Kept"
    ]);
    for (const [minutes, duration] of [
      [0.2, "less than a minute"],
      [1, "1 min"],
      [120, "2 h"],
      [135, "2 h 15 min"]
    ] as const) {
      assert.deepEqual(lines({
        ...run,
        asset: { id: "asset-1", path: null },
        count: 1,
        to: minutes * 60_000,
        versions: null,
        summary: null
      }), [
        `edited asset-1 — 1 change over ${duration}`,
        "Asset: asset-1",
        `Changes: 1 change over ${duration}`,
        "Versions: No longer kept"
      ]);
    }
  });

  test("describes assets, tags, folders and settings, leaving out the facts they lack", () => {
    const asset = { type: "asset", asset: kForest, at: 10 } as const;
    const tag = { type: "tag", asset: kForest, at: 10, name: "v1" } as const;
    const folder = { type: "folder", at: 10, path: "art" } as const;

    for (const [fields, expected] of [
      [{ ...asset, action: "created" }, ["created levels/forest", "Asset: levels/forest"]],
      [{ ...asset, action: "renamed", previousPath: "old" }, [
        "renamed old to levels/forest",
        "Asset: levels/forest",
        "Previous path: old"
      ]],
      [{ ...asset, action: "restored", tag: "v1" }, [
        "restored levels/forest — from the tag \"v1\"",
        "Asset: levels/forest",
        "Restored from: v1"
      ]],
      [{ ...tag, action: "created", message: "first" }, [
        "tagged levels/forest \"v1\" — first",
        "Asset: levels/forest",
        "Tag: v1",
        "Message: first"
      ]],
      [{ ...tag, action: "deleted" }, [
        "removed the tag \"v1\" from levels/forest",
        "Asset: levels/forest",
        "Tag: v1"
      ]],
      [{ ...folder, action: "deleted" }, ["deleted the folder art", "Folder: art"]],
      [{ ...folder, action: "moved", previousPath: "old" }, [
        "moved the folder old to art",
        "Folder: art",
        "Previous path: old"
      ]],
      [{ type: "settings", at: 10, section: "loop", before: {}, after: {} }, [
        "changed the game loop settings",
        "Section: Game loop settings"
      ]]
    ] as const) {
      assert.deepEqual(lines(fields), expected);
    }
  });

  test("describes each account activity", () => {
    const username = "bob";
    const role = "editor";
    const cases: Array<[AuditAccountActivity, ...string[]]> = [
      [{ type: "registered", username, pending: false }, "registered", "Person: bob"],
      [
        { type: "registered", username, pending: true },
        "requested access",
        "Person: bob",
        "Status: Waiting for approval"
      ],
      [{ type: "joined", username, pending: false }, "joined", "Person: bob"],
      [
        { type: "joined", username, pending: true },
        "asked to join",
        "Person: bob",
        "Status: Waiting for approval"
      ],
      [{ type: "approved", username, role }, "approved bob as editor", "Person: bob", "Role: editor"],
      [{ type: "invited", username, role }, "added bob as editor", "Person: bob", "Role: editor"],
      [{ type: "denied", username }, "denied bob", "Person: bob"],
      [
        { type: "role-changed", username, from: "viewer", to: role },
        "changed the role of bob: viewer → editor",
        "Person: bob",
        "Role: viewer → editor"
      ],
      [{ type: "owner-transferred", username }, "made bob the owner", "Person: bob"],
      [{ type: "removed", username }, "removed bob", "Person: bob"],
      [{ type: "deleted", username }, "deleted the account of bob", "Person: bob"],
      [
        { type: "share-link-created", asset: kForest },
        "created a share link to levels/forest",
        "Asset: levels/forest"
      ],
      [
        { type: "share-link-revoked", asset: kForest },
        "revoked a share link to levels/forest",
        "Asset: levels/forest"
      ],
      [{ type: "agent-token-created", name: "ci" }, "created the agent token \"ci\"", "Token: ci"],
      [{ type: "agent-token-revoked", name: "ci" }, "revoked the agent token \"ci\"", "Token: ci"],
      [
        { type: "invitation-created", role },
        "created an invitation link with the role editor",
        "Role: editor"
      ],
      [
        { type: "invitation-revoked", role },
        "revoked an invitation link with the role editor",
        "Role: editor"
      ]
    ];

    for (const [activity, ...expected] of cases) {
      assert.deepEqual(lines({ type: "account", at: 10, activity }), expected);
    }
  });
});
