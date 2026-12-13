// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Lantern,
  TargetPath,
  Tour
} from "@jolly-pixel/lantern";
import {
  MemoryStorageAdapter,
  type ContextMenu
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { REPLAY_TOUR_STEP } from "#src/ui/lantern/replayTourStep.ts";
import {
  mountToolbar as mount,
  query
} from "../helpers/ui/toolbar.ts";

function tour(
  id: string
): Tour {
  return new Tour({
    id,
    version: 1,
    title: `Tour ${id}`,
    steps: [
      {
        id: "welcome",
        title: "Welcome",
        body: ""
      }
    ]
  });
}

describe("EditorToolbar tours", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("shows the bar for tours alone, and the replay target opens the menu holding them", async() => {
    const lantern = new Lantern({ storage: new MemoryStorageAdapter() });
    const basics = tour("basics");
    const release = lantern.register(basics);
    const element = await mount(null, null, { lantern });
    const menu = query<ContextMenu>(element, "#toolbar-menu");
    assert.ok(menu);

    const button = new TargetPath(REPLAY_TOUR_STEP.target).resolve(document);
    assert.ok(button instanceof HTMLElement);
    button.click();
    menu.dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "tour:basics" }
    }));

    assert.ok(!element.hasAttribute("empty"));
    assert.deepEqual(
      menu.items.map((entry) => (entry === "separator" ? entry : entry.id)),
      ["tours"]
    );
    assert.equal(lantern.current?.tour, basics);

    lantern.current?.skip();
    release();
    await element.updateComplete;
    assert.ok(element.hasAttribute("empty"));
    assert.equal(query(element, "[data-tour=tours]"), null);
  });
});
