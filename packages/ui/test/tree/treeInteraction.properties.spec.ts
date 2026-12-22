// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { TreeSnapshot } from "../../src/tree/model.ts";
import { TreeReparent } from "../../src/tree/TreeReparent.ts";
import {
  idleTreeInteraction,
  resolveTreeKey,
  type TreeInteraction
} from "../../src/tree/interaction.ts";
import { FOREST } from "../helpers/tree/forest.ts";

// CONSTANTS
const kKey = fc.constantFrom("ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Escape");

describe("tree keyboard properties", () => {
  test("during a keyboard move the cursor never rests on a moved row or inside a moved branch", () => {
    fc.assert(
      fc.property(FOREST, fc.nat(), fc.array(kKey, { maxLength: 30 }), (
        { nodes, expanded },
        start,
        keys
      ) => {
        const snapshot = new TreeSnapshot(nodes, expanded);
        const rows = snapshot.visibleRows;
        let activeId = rows[start % rows.length].node.id;
        let interaction: TreeInteraction = idleTreeInteraction();
        for (const key of keys) {
          const action = resolveTreeKey({
            key,
            rows,
            activeId,
            interaction,
            selected: [activeId],
            expanded,
            reorderable: true,
            renamableIds: new Set()
          });
          if (action?.kind === "select") {
            activeId = action.id;
          }
          else if (action?.kind === "interaction") {
            interaction = action.interaction;
          }
          if (interaction.kind !== "keyboard-move") {
            continue;
          }

          const { movedIds, cursorId } = interaction;
          assert.ok(rows.some((row) => row.node.id === cursorId), "cursor on a hidden row");
          assert.ok(
            !movedIds.some((id) => snapshot.isSelfOrDescendant(id, cursorId)),
            `cursor ${cursorId} sits inside moved ${movedIds}`
          );
        }
      })
    );
  });

  test("Enter during a keyboard move only commits a drop the tree accepts", () => {
    fc.assert(
      fc.property(FOREST, fc.nat(), fc.array(kKey, { maxLength: 20 }), (
        { nodes, expanded },
        start,
        keys
      ) => {
        const rows = new TreeSnapshot(nodes, expanded).visibleRows;
        const activeId = rows[start % rows.length].node.id;
        let interaction: TreeInteraction = idleTreeInteraction();
        for (const key of [" ", ...keys]) {
          const action = resolveTreeKey({
            key,
            rows,
            activeId,
            interaction,
            selected: [],
            expanded,
            reorderable: true,
            renamableIds: new Set()
          });
          if (action?.kind === "interaction") {
            interaction = action.interaction;
          }
        }
        fc.pre(interaction.kind === "keyboard-move");

        assert.ok(new TreeReparent({
          nodes,
          movedIds: interaction.movedIds,
          targetId: interaction.cursorId,
          where: interaction.where
        }).allowed, `Enter would drop ${interaction.movedIds} ${interaction.where} ${interaction.cursorId}`);
      })
    );
  });
});
