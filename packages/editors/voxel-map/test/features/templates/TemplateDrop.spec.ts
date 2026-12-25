// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { TemplateDrop } from "../../../src/features/templates/TemplateDrop.ts";
import { PlacementSession } from "../../helpers/placement/PlacementSession.ts";
import { cell } from "../../helpers/voxels.ts";

// CONSTANTS
const kViewportEdge = 100;

function setup() {
  const session = new PlacementSession();
  const drop = new TemplateDrop({
    templateId: session.template.id,
    placement: session.placement,
    pointAt: (clientX, clientY) => (
      clientX < kViewportEdge ? cell(clientX, 0, clientY) : null
    )
  });

  return {
    session,
    placement: session.placement,
    drop
  };
}

describe("TemplateDrop", () => {
  test("places the template at the hovered cell, then follows the pointer", () => {
    const { session, drop } = setup();

    drop.hover(3, 4);
    assert.equal(drop.placing, true);
    assert.equal(session.current.template, session.template);
    assert.deepEqual(session.current.placement.position, cell(3, 0, 4));

    drop.hover(7, 1);
    assert.deepEqual(session.current.placement.position, cell(7, 0, 1));
  });

  test("keeps the placement staged when dropped over the viewport", () => {
    const { session, drop } = setup();

    drop.hover(3, 4);
    drop.finish("commit");

    assert.equal(drop.placing, false);
    assert.deepEqual(session.current.placement.position, cell(3, 0, 4));
  });

  test("cancels its placement when the pointer leaves or the drag is cancelled", () => {
    const { placement, drop } = setup();

    drop.hover(3, 4);
    drop.hover(kViewportEdge, 4);
    assert.equal(drop.placing, false);
    assert.equal(placement.current, null);

    drop.hover(3, 4);
    drop.finish("cancel");
    assert.equal(placement.current, null);
  });

  test("leaves an unrelated placement alone when cancelled outside the viewport", () => {
    const { session, drop } = setup();
    session.placeHouse(9, 9, 9);

    drop.hover(kViewportEdge, 0);
    drop.finish("cancel");

    assert.deepEqual(session.current.placement.position, cell(9, 9, 9));
  });
});
