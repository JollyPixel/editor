// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  it,
  type TestContext
} from "node:test";

// Import Third-party Dependencies
import { InvalidPasswordError } from "@jolly-pixel/accounts";
import { Accounts } from "@jolly-pixel/accounts/node";
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";
import {
  ProjectList,
  type ProjectHost
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { LocalStudio } from "../../src/server/LocalStudio.ts";
import { tempDir } from "../helpers/tempDir.ts";

// CONSTANTS
const kPassword = "correct horse battery staple";

interface Fixture {
  dir: string;
  accounts: Accounts;
  studio: LocalStudio;
  unavailable: Map<string, string>;
}

async function writeProjectFile(
  root: string
): Promise<void> {
  const file = path.join(root, PROJECT_FILE_PATH);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify({ version: 1 }));
}

async function fixture(
  t: TestContext
): Promise<Fixture> {
  const dir = await tempDir(t, "desktop-studio-");
  const accounts = await Accounts.open({});
  t.after(() => accounts[Symbol.dispose]());
  const list = new ProjectList({
    file: path.join(dir, "state", "projects.json"),
    folder: path.join(dir, "created")
  });
  const unavailable = new Map<string, string>();
  const host: ProjectHost = {
    statuses: async() => (await list.list()).map((entry) => {
      return {
        ...entry,
        id: null,
        access: null,
        unavailable: unavailable.get(entry.slug) ?? null
      };
    }),
    remove: (slug) => list.remove(slug)
  };

  return {
    dir,
    accounts,
    studio: new LocalStudio({
      list,
      host,
      accounts,
      openProject: writeProjectFile
    }),
    unavailable
  };
}

function cookieHeader(
  sessionCookie: unknown
): { cookie: string; } {
  assert.ok(typeof sessionCookie === "string");

  return {
    cookie: sessionCookie.split(";")[0]
  };
}

describe("LocalStudio", () => {
  it("creates a project in the chosen folder and answers its slug", async(t) => {
    const { dir, studio } = await fixture(t);
    const root = path.join(dir, "games", "Castle");

    assert.equal(await studio.answer({ name: "create", root }), "Castle");

    assert.deepEqual(await studio.answer({ name: "list" }), [{
      slug: "Castle",
      root,
      unavailable: null
    }]);
    assert.ok((await fs.stat(path.join(root, PROJECT_FILE_PATH))).isFile());
  });

  it("lists why a project cannot open", async(t) => {
    const { dir, studio, unavailable } = await fixture(t);
    const root = path.join(dir, "terrain");
    await writeProjectFile(root);
    unavailable.set("terrain", "the shell lacks the terrain editor");

    await studio.answer({ name: "add", root });

    assert.deepEqual(await studio.answer({ name: "list" }), [{
      slug: "terrain",
      root,
      unavailable: "the shell lacks the terrain editor"
    }]);
  });

  it("has no session until it creates the owner, then signs the owner in on each start", async(t) => {
    const { accounts, studio } = await fixture(t);

    const before = studio.sessionCookie();
    const created = await studio.answer({
      name: "create-owner",
      username: "Alice",
      password: kPassword
    });

    assert.equal(before, null);
    assert.equal(accounts.signedIn(cookieHeader(created))?.username, "Alice");
    assert.equal(
      accounts.signedIn(cookieHeader(studio.sessionCookie()))?.owner,
      true
    );
  });

  it("refuses a password shorter than the studio accepts", async(t) => {
    const { accounts, studio } = await fixture(t);

    await assert.rejects(
      studio.answer({
        name: "create-owner",
        username: "Alice",
        password: "short"
      }),
      InvalidPasswordError
    );
    assert.equal(accounts.owner(), null);
  });
});
