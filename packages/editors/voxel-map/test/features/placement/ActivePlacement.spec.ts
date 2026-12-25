// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import {
  LOWER_CORNER,
  PlacementSession
} from "../../helpers/placement/PlacementSession.ts";
import { cell } from "../../helpers/voxels.ts";

describe("ActivePlacement", () => {
  const cases: [string, (session: PlacementSession) => void, object][] = [
    [
      "a template",
      (session) => session.placeHouse(),
      {
        icon: "template",
        caption: "House → Ground",
        savable: false,
        deletable: false,
        templateName: "House"
      }
    ],
    [
      "a layer, named once",
      ({ placement }) => placement.transformLayer("Draft"),
      {
        icon: "voxel-layer",
        caption: "Draft",
        savable: true,
        deletable: false,
        templateName: "Draft"
      }
    ],
    [
      "a region, saved under the name of its layer",
      ({ placement }) => placement.liftRegion("Draft", LOWER_CORNER),
      {
        icon: "marquee",
        caption: "Selection → Draft",
        savable: true,
        deletable: true,
        templateName: "Draft selection"
      }
    ],
    [
      "a pasted copy",
      (session) => {
        session.placeHouse();
        session.placement.copy();
        session.placement.paste(cell(0, 0, 0));
      },
      {
        icon: "paste",
        caption: "House → Ground",
        savable: true,
        deletable: false,
        templateName: "House"
      }
    ]
  ];

  for (const [title, start, expected] of cases) {
    test(`describes ${title}`, () => {
      const session = new PlacementSession();
      start(session);

      const { icon, caption, savable, deletable, templateName } = session.current;
      assert.deepEqual({ icon, caption, savable, deletable, templateName }, expected);
    });
  }

  test("can only be committed into a target layer", () => {
    const session = new PlacementSession();
    session.placeHouse();
    assert.equal(session.current.committable, true);
    assert.equal(session.current.commitLabel("Enter"), "Commit into Ground (Enter)");

    session.world.removeLayer("Draft");
    session.world.removeLayer("Ground");
    assert.equal(session.current.committable, false);
    assert.equal(session.current.commitLabel("Enter"), "Commit (add a voxel layer first)");
    assert.equal(session.current.caption, "House");
  });

  test("snapshots its voxels as turned", () => {
    const session = new PlacementSession();
    session.placement.liftConnected("Draft", cell(0, 0, 0));
    session.placement.turn({ rotation: 1 });

    assert.deepEqual(session.current.snapshot().size, cell(1, 1, 3));
  });
});
