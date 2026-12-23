// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CATALOG_APPLIED,
  CATALOG_CHANGED,
  CATALOG_CREATE,
  CATALOG_CREATE_FOLDER,
  CATALOG_DELETE,
  CATALOG_DELETE_FOLDER,
  CATALOG_FOLDERS,
  CATALOG_MOVE_FOLDER,
  CATALOG_REJECTED,
  CATALOG_RENAME,
  type CatalogActivityEntry,
  type CatalogCommand,
  type CatalogMessage
} from "#src/index.ts";
import { bytes } from "../../helpers/bytes.ts";
import {
  catalogRoom,
  type CatalogRoomHarness
} from "../../helpers/catalog.ts";

async function createAll(
  room: CatalogRoomHarness,
  paths: string[]
): Promise<string[]> {
  const assetIds: string[] = [];
  for (const path of paths) {
    assetIds.push((await room.sync.create(path, path)).assetId);
  }
  room.broadcasts.length = 0;

  return assetIds;
}

function changeCounts(
  broadcasts: CatalogMessage[]
): [string, number?][] {
  return broadcasts.map((message) => (message.type === CATALOG_CHANGED ?
    [message.type, message.changes.length] :
    [message.type]));
}

describe("CatalogExtension — create", () => {
  test("writes the asset as the sender, broadcasts the change and acknowledges the author", async() => {
    await using room = await catalogRoom();

    const reply = await room.send({
      type: CATALOG_CREATE,
      requestId: "r1",
      path: "textures/grass.png",
      content: bytes("grass")
    });
    await room.sync.projector.flush();

    assert.deepEqual(await room.sync.files(), { "textures/grass.png": "grass" });
    assert.deepEqual(room.broadcasts[0], { type: CATALOG_FOLDERS, folders: ["textures"] });
    assert.deepEqual(changeCounts(room.broadcasts), [[CATALOG_FOLDERS], [CATALOG_CHANGED, 1]]);
    assert.deepEqual(reply, {
      type: CATALOG_APPLIED,
      requestId: "r1",
      command: CATALOG_CREATE,
      assetId: room.sync.assetIndex.byPath("textures/grass.png")?.id
    });
    assert.deepEqual((await room.sync.lifecycle())[0].actor, {
      type: "user",
      id: "alice-subject"
    });
  });

  test("rejects a used path to the author only, unless asked to suffix it", async() => {
    await using room = await catalogRoom();
    await createAll(room, ["a.png"]);
    const create = {
      type: CATALOG_CREATE,
      requestId: "r3",
      path: "a.png",
      content: bytes("two")
    } as const;

    const { reason, ...rejected } = await room.send(create) as { reason: string; };
    assert.match(reason, /already used/);
    assert.deepEqual(rejected, {
      type: CATALOG_REJECTED,
      requestId: "r3",
      command: CATALOG_CREATE
    });
    assert.deepEqual(room.broadcasts, []);

    const suffixed = await room.send({ ...create, onConflict: "suffix" });
    assert.strictEqual(suffixed.type, CATALOG_APPLIED);
    assert.ok(room.sync.assetIndex.byPath("a-2.png"));
  });

  test("rejects an unsafe path and content over the size limit without writing", async() => {
    await using room = await catalogRoom(4);

    for (const [path, content] of [["../escape.png", "x"], ["a.png", "12345"]]) {
      const reply = await room.send({
        type: CATALOG_CREATE,
        requestId: "r1",
        path,
        content: bytes(content)
      });
      assert.strictEqual(reply.type, CATALOG_REJECTED, path);
    }
    assert.deepEqual(room.broadcasts, []);
    assert.strictEqual(room.projection.size, 0);
  });
});

describe("CatalogExtension — command lists", () => {
  test("a rename list broadcasts its folders and changes once, then the count", async() => {
    await using room = await catalogRoom();
    const assetIds = await createAll(room, ["a.png", "b.png", "c.png"]);

    const reply = await room.send({
      type: CATALOG_RENAME,
      requestId: "r1",
      renames: assetIds.map((assetId, index) => {
        return {
          assetId,
          to: `moved/sub-${index}/${index}.png`
        };
      })
    });

    assert.deepEqual(changeCounts(room.broadcasts), [[CATALOG_FOLDERS], [CATALOG_CHANGED, 3]]);
    assert.strictEqual(room.sync.assetIndex.byId(assetIds[2])?.path, "moved/sub-2/2.png");
    assert.deepEqual(reply, {
      type: CATALOG_APPLIED,
      requestId: "r1",
      command: CATALOG_RENAME,
      applied: 3
    });
  });

  test("a rename list stops at the first refused rename and names it", async() => {
    const cases = [
      { targets: ["x.png", "c.png", "y.png"], applied: 1, paths: ["x.png", "b.png", "c.png"] },
      { targets: ["b.png", "x.png"], applied: 0, paths: ["a.png", "b.png", "c.png"] }
    ];
    for (const { targets, applied, paths } of cases) {
      await using room = await catalogRoom();
      const assetIds = await createAll(room, ["a.png", "b.png", "c.png"]);

      const { failure, ...reply } = await room.send({
        type: CATALOG_RENAME,
        requestId: "r1",
        renames: targets.map((to, index) => {
          return { assetId: assetIds[index], to };
        })
      }) as { failure?: string; };

      assert.match(failure ?? "", /already used/);
      assert.deepEqual(reply, {
        type: CATALOG_APPLIED,
        requestId: "r1",
        command: CATALOG_RENAME,
        applied
      });
      assert.deepEqual(assetIds.map((id) => room.sync.assetIndex.byId(id)?.path), paths);
      assert.deepEqual(
        changeCounts(room.broadcasts),
        applied === 0 ? [] : [[CATALOG_CHANGED, applied]]
      );
    }
  });

  test("a delete list removes every asset", async() => {
    await using room = await catalogRoom();
    const assetIds = await createAll(room, ["a.png", "b.png"]);

    const reply = await room.send({
      type: CATALOG_DELETE,
      requestId: "r1",
      assetIds
    });

    assert.strictEqual(room.projection.size, 0);
    assert.deepEqual(reply, {
      type: CATALOG_APPLIED,
      requestId: "r1",
      command: CATALOG_DELETE,
      applied: 2
    });
  });
});

describe("CatalogExtension — folder commands", () => {
  test("create, move and delete a folder, broadcasting the folder list", async() => {
    await using room = await catalogRoom();
    const steps = [
      {
        command: { type: CATALOG_CREATE_FOLDER, requestId: "r1", path: "maps/draft" },
        reply: { path: "maps/draft" },
        folders: ["maps", "maps/draft"]
      },
      {
        command: { type: CATALOG_MOVE_FOLDER, requestId: "r2", from: "maps", to: "levels/maps" },
        reply: { from: "maps", path: "levels/maps" },
        folders: ["levels", "levels/maps", "levels/maps/draft"]
      },
      {
        command: { type: CATALOG_DELETE_FOLDER, requestId: "r3", path: "levels" },
        reply: { path: "levels" },
        folders: []
      }
    ] as const;
    for (const { command, reply, folders } of steps) {
      assert.deepEqual(await room.send(command), {
        type: CATALOG_APPLIED,
        requestId: command.requestId,
        command: command.type,
        ...reply
      });
      assert.deepEqual(await room.sync.source.folders(), folders);
      assert.deepEqual(room.broadcasts.at(-1), { type: CATALOG_FOLDERS, folders });
    }
  });

  test("delete-folder waits for pending projections before removing it", async() => {
    await using room = await catalogRoom();
    const { assetId } = await room.sync.create("maps/overworld.json", "{}");
    await room.sync.projector.flush();
    await room.sync.remove(assetId);

    const reply = await room.send({ type: CATALOG_DELETE_FOLDER, requestId: "r1", path: "maps" });

    assert.strictEqual(reply.type, CATALOG_APPLIED);
    assert.deepEqual(await room.sync.source.folders(), []);
  });

  test("rejects a folder outside the project or in a reserved path", async() => {
    await using room = await catalogRoom();
    await room.sync.source.createFolder("maps");

    const refused: CatalogCommand[] = [
      { type: CATALOG_CREATE_FOLDER, requestId: "r1", path: "../outside" },
      { type: CATALOG_CREATE_FOLDER, requestId: "r2", path: ".jollypixel/drafts" },
      { type: CATALOG_DELETE_FOLDER, requestId: "r3", path: ".jollypixel" },
      { type: CATALOG_MOVE_FOLDER, requestId: "r4", from: ".jollypixel/objects", to: "history" },
      { type: CATALOG_MOVE_FOLDER, requestId: "r5", from: "maps", to: ".jollypixel/maps" }
    ];
    for (const command of refused) {
      assert.strictEqual((await room.send(command)).type, CATALOG_REJECTED, command.requestId);
    }
    assert.deepEqual(await room.sync.source.folders(), ["maps"]);
  });

  test("reports each applied command with its actor, and no rejected one", async() => {
    await using room = await catalogRoom();
    const reported: CatalogActivityEntry[] = [];
    room.backend.activity.on("applied", (entry) => reported.push(entry));

    for (const path of ["maps", "../outside"]) {
      await room.send({ type: CATALOG_CREATE_FOLDER, requestId: path, path });
    }

    assert.deepEqual(reported, [{
      applied: {
        command: CATALOG_CREATE_FOLDER,
        path: "maps"
      },
      actor: {
        type: "user",
        id: "alice-subject"
      }
    }]);
  });
});
