// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  MAX_PROJECT_INSTRUCTIONS_LENGTH,
  projectInstructions,
  type InstructionsCatalog
} from "#src/mcp/projectInstructions.ts";

// CONSTANTS
const kEncoder = new TextEncoder();

function catalog(
  files: Record<string, string>
): () => Promise<InstructionsCatalog> {
  const records: AssetRecordData[] = Object.keys(files).map((path, index) => {
    return {
      id: `asset-${index}`,
      kind: "text",
      path
    };
  });

  return () => Promise.resolve({
    records: () => records.values(),
    read: (assetId) => {
      const record = records.find(({ id }) => id === assetId);
      if (record === undefined) {
        return Promise.reject(new Error(`role "viewer" may not read ${assetId}`));
      }

      return Promise.resolve(kEncoder.encode(files[record.path]));
    }
  });
}

describe("projectInstructions", () => {
  test("answers nothing when the project has no root AGENTS.md", async() => {
    const instructions = await projectInstructions(catalog({
      "README.md": "# Forest",
      "docs/AGENTS.md": "Nested files are not read."
    }));

    assert.equal(instructions, null);
  });

  test("answers the root AGENTS.md under a This project heading", async() => {
    const instructions = await projectInstructions(catalog({
      "AGENTS.md": "Name every actor in French."
    }));

    assert.match(instructions ?? "", /^## This project\n/);
    assert.match(instructions ?? "", /\(asset asset-0\)/);
    assert.ok(instructions?.endsWith("\n\nName every actor in French."));
  });

  test("cuts a long AGENTS.md and says where to read the rest", async() => {
    const text = "a".repeat(MAX_PROJECT_INSTRUCTIONS_LENGTH + 10);

    const instructions = await projectInstructions(catalog({ "AGENTS.md": text })) ?? "";

    assert.ok(!instructions.includes(text));
    assert.match(
      instructions,
      /\[Cut at 32000 of 32010 characters: read the rest with the lines intent on asset asset-0\.\]$/
    );
  });

  test("says when the studio cannot be read", async() => {
    const unreachable = await projectInstructions(
      () => Promise.reject(new Error("The studio is unreachable."))
    );

    assert.match(unreachable ?? "", /could not be read \(The studio is unreachable\.\)/);
  });
});
