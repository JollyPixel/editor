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
  Tour,
  Welcome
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

  test("shows the bar for tours alone, and starts the only tour from the replay target", async() => {
    const lantern = new Lantern({ storage: new MemoryStorageAdapter() });
    const basics = tour("basics");
    const release = lantern.register(basics);
    const element = await mount(null, null, { lantern });

    const button = new TargetPath(REPLAY_TOUR_STEP.target).resolve(document);
    assert.ok(button instanceof HTMLElement);
    button.click();

    assert.ok(!element.hasAttribute("empty"));
    assert.equal(lantern.current?.tour, basics);

    lantern.current?.skip();
    release();
    await element.updateComplete;
    assert.ok(element.hasAttribute("empty"));
    assert.equal(query(element, "[data-tour=tours]"), null);
  });

  test("lists several tours in a menu with a check on the ones taken", async() => {
    const lantern = new Lantern({ storage: new MemoryStorageAdapter() });
    const basics = tour("basics");
    lantern.register(basics);
    lantern.register(tour("brushes"));
    lantern.seen.record(basics);
    const element = await mount(null, null, { lantern });
    const menu = query<ContextMenu>(element, "#tours-menu")!;

    query(element, "[data-tour=tours]")!.click();
    menu.dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "brushes" }
    }));

    assert.deepEqual(menu.items, [
      {
        id: "basics",
        label: "Tour basics",
        icon: "check"
      },
      {
        id: "brushes",
        label: "Tour brushes"
      }
    ]);
    assert.equal(lantern.current?.tour.id, "brushes");
  });

  test("puts the welcome above the tours and shows it from the menu", async() => {
    const welcomes: string[] = [];
    const lantern = new Lantern({
      storage: new MemoryStorageAdapter(),
      autoStart: false,
      presentWelcome: (welcome) => {
        welcomes.push(welcome.id);

        return Promise.resolve(null);
      }
    });
    const basics = tour("basics");
    lantern.register(basics);
    lantern.greet(new Welcome({
      id: "editor.welcome",
      version: 1,
      title: "Welcome",
      body: "",
      paths: [
        {
          id: "quick",
          title: "Quick",
          body: "",
          tours: [basics]
        }
      ]
    }));
    const element = await mount(null, null, { lantern });
    const menu = query<ContextMenu>(element, "#tours-menu")!;

    query(element, "[data-tour=tours]")!.click();
    const [welcome, separator] = menu.items;
    menu.dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "lantern:welcome" }
    }));

    assert.equal(lantern.current, null);
    assert.deepEqual([welcome, separator], [
      {
        id: "lantern:welcome",
        label: "Welcome…"
      },
      "separator"
    ]);
    assert.deepEqual(welcomes, ["editor.welcome"]);
  });
});
