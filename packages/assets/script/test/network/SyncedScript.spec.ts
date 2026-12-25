// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import type { ScriptStep } from "#src/network/types.ts";
import { TextEdit } from "#src/model/TextEdit.ts";
import {
  editFromSteps,
  editStepsArbitrary,
  textArbitrary
} from "../helpers/edits.ts";
import { ScriptSession } from "../helpers/ScriptSession.ts";

async function openPair(
  text: string
) {
  const session = new ScriptSession(text);
  const alice = await session.join("A");
  const bob = await session.join("B");
  const answers: Array<[string, ScriptStep | null]> = [];
  alice.synced.receipts.subscribe("confirmed", (step) => answers.push(["confirmed", step]));
  alice.synced.receipts.subscribe("refused", (step) => answers.push(["refused", step]));

  return {
    session,
    alice,
    bob,
    answers,
    step: (at: number, insert: string) => alice.synced.applyStep({
      action: "edited",
      changes: [{ at, insert }]
    })
  };
}

describe("SyncedScript", () => {
  test("sends the steps taken while one is unconfirmed together, and confirms each", async() => {
    const { session, alice, bob, answers, step } = await openPair("x");

    const steps = [step(0, "h"), step(1, "i"), step(2, "!")];
    bob.document.edit(TextEdit.insertion(0, "y"));
    assert.equal(alice.room.sent.length, 1);
    await session.settleOn("yhi!x");

    assert.deepEqual(answers, steps.map((taken) => ["confirmed", taken]));
  });

  test("an undo after a peer edit only reverts the local edit", async() => {
    const { session, alice, bob } = await openPair("line\n");

    alice.document.edit(TextEdit.insertion(5, "mine"));
    await session.settle();
    bob.document.edit(TextEdit.insertion(0, "// peer\n"));
    await session.settleOn("// peer\nline\nmine");
    alice.document.undo();
    await session.settleOn("// peer\nline\n");
  });

  test("a snapshot refuses the steps not sent yet and shows the sent one rebased", async() => {
    const { session, alice, bob, answers, step } = await openPair("ab");

    bob.document.edit(TextEdit.insertion(0, "X"));
    await session.upload(bob);
    const [sent, held] = [step(2, "1"), step(3, "2")];
    await session.resnapshot(alice);
    await session.settleOn("Xab1");

    assert.deepEqual(answers, [["refused", held], ["confirmed", sent]]);
  });

  test("an edit typed right after a snapshot builds on the snapshot's version", async() => {
    const { session, alice, bob } = await openPair("a");

    alice.document.edit(new TextEdit([
      { at: 0, delete: "a" },
      { at: 0, insert: "x" }
    ]));
    await session.upload(alice);
    await session.resnapshot(bob);
    bob.document.edit(TextEdit.deletion(0, "x"));
    await session.settleOn("");
  });

  test("drops a step that does not fit the text, and asks for a snapshot when a peer's does not", async() => {
    const { alice, answers, step } = await openPair("ab");
    const misfit = {
      action: "edited" as const,
      changes: [{ at: 1, delete: "zz" }]
    };

    assert.equal(alice.synced.applyStep(misfit), null);
    assert.deepEqual(alice.room.sent, []);

    step(2, "1");
    const held = step(3, "2");
    for (const version of [8, 9]) {
      alice.room.receive({
        type: "command",
        version,
        data: { ...misfit, clientId: "B", seq: 1, timestamp: 0 }
      });
    }

    assert.equal(alice.room.resyncs, 1);
    assert.equal(alice.document.text, "ab12");
    assert.deepEqual(answers, [["refused", held]]);
  });

  test("sends nothing once disposed", async() => {
    const { alice } = await openPair("ab");

    alice.synced.dispose();
    alice.document.edit(TextEdit.insertion(0, "x"));

    assert.deepEqual(alice.room.sent, []);
  });

  test("random concurrent edits, undos and snapshots converge on every peer", async() => {
    const actionArbitrary = fc.record({
      peer: fc.nat(2),
      kind: fc.constantFrom("edit", "edit", "undo", "upload", "deliver", "resnapshot"),
      steps: editStepsArbitrary
    });

    await fc.assert(fc.asyncProperty(
      textArbitrary,
      fc.array(actionArbitrary, { maxLength: 24 }),
      async(text, actions) => {
        const session = new ScriptSession(text);
        for (const clientId of ["A", "B", "C"]) {
          await session.join(clientId);
        }

        for (const { peer: index, kind, steps } of actions) {
          const peer = session.peers[index];
          if (kind === "edit") {
            peer.document.edit(editFromSteps(peer.document.text, steps));
          }
          else if (kind === "undo") {
            peer.document.undo();
          }
          else {
            await session[kind](peer);
          }
        }
        await session.settle();
      }
    ), { numRuns: 150 });
  });
});
