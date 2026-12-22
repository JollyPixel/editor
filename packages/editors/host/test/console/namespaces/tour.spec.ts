// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CommandConsole } from "@jolly-pixel/console";
import {
  Lantern,
  Tour,
  Welcome
} from "@jolly-pixel/lantern";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { tourConsole } from "#src/console/namespaces/tour.ts";

function tour(
  id: string
): Tour {
  return new Tour({
    id,
    version: 1,
    title: id,
    steps: [
      {
        id: "welcome",
        title: "Welcome",
        body: ""
      }
    ]
  });
}

function registerTours() {
  const commands = new CommandConsole();
  const lantern = new Lantern({ storage: new MemoryStorageAdapter() });
  const basics = tour("editor.basics");
  const brushes = tour("editor.brushes");
  lantern.register(basics);
  lantern.register(brushes);
  tourConsole(commands, { lantern });

  return {
    commands,
    lantern,
    basics,
    brushes
  };
}

async function run(
  commands: CommandConsole,
  line: string
): Promise<string> {
  const printed = await commands.submit(line);

  return printed.map((entry) => entry.text).join("\n");
}

describe("tour console", () => {
  test("start runs a registered tour and closes the console", async() => {
    const { commands, lantern, basics } = registerTours();
    let closed = false;
    commands.on("close-requested", () => {
      closed = true;
    });

    await commands.submit("/tour.start editor.basics");

    assert.equal(lantern.current?.tour, basics);
    assert.equal(closed, true);
  });

  test("start prints an error for an unknown id", async() => {
    const { commands, lantern } = registerTours();

    assert.match(
      await run(commands, "/tour.start editor.missing"),
      /No tour "editor\.missing" is registered/
    );
    assert.equal(lantern.current, null);
  });

  test("reset forgets one tour, or every tour and resumes offers without an id", async() => {
    const { commands, lantern, basics, brushes } = registerTours();
    lantern.seen.record(basics);
    lantern.seen.record(brushes);
    lantern.seen.mute();

    await commands.submit("/tour.reset editor.basics");
    assert.equal(lantern.seen.has(basics), false);
    assert.equal(lantern.seen.has(brushes), true);
    assert.equal(lantern.seen.muted, true);

    await commands.submit("/tour.reset");
    assert.equal(lantern.seen.has(brushes), false);
    assert.equal(lantern.seen.muted, false);
  });

  test("list marks the tours already taken", async() => {
    const { commands, lantern, basics } = registerTours();
    lantern.seen.record(basics);

    const printed = await commands.submit("/tour.list");

    const lines = printed.map((entry) => entry.text);
    assert.deepEqual(lines, [
      "editor.basics  editor.basics (seen)",
      "editor.brushes  editor.brushes"
    ]);
  });
});

describe("tour console welcome", () => {
  function greeted() {
    const tours = registerTours();
    const shown: string[] = [];
    const lantern = new Lantern({
      storage: new MemoryStorageAdapter(),
      autoStart: false,
      presentWelcome: (welcome) => {
        shown.push(welcome.id);

        return Promise.resolve(null);
      }
    });
    const commands = new CommandConsole();
    tourConsole(commands, { lantern });
    const welcome = new Welcome({
      id: "editor.welcome",
      version: 1,
      title: "Welcome",
      body: "",
      paths: [
        {
          id: "quick",
          title: "Quick",
          body: "",
          tours: [tours.basics]
        }
      ]
    });
    lantern.greet(welcome);

    return {
      commands,
      lantern,
      welcome,
      shown
    };
  }

  test("welcome shows the welcome of the editor", async() => {
    const { commands, shown } = greeted();

    await commands.submit("/tour.welcome");

    assert.deepEqual(shown, ["editor.welcome"]);
  });

  test("welcome tells when the editor has none", async() => {
    const { commands } = registerTours();

    assert.equal(await run(commands, "/tour.welcome"), "This editor has no welcome");
  });

  test("reset without an id forgets the chosen path", async() => {
    const { commands, lantern, welcome } = greeted();
    lantern.seen.choose(welcome, welcome.recommended);

    await commands.submit("/tour.reset");

    assert.equal(lantern.seen.path(welcome), null);
  });
});
