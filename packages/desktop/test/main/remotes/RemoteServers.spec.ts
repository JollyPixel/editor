// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  it,
  type TestContext
} from "node:test";

// Import Internal Dependencies
import { JsonFileError } from "../../../src/common/errors/JsonFileError.ts";
import { RemoteServersError } from "../../../src/main/remotes/errors/RemoteServersError.ts";
import { ServerAddressError } from "../../../src/main/remotes/errors/ServerAddressError.ts";
import { RemoteServers } from "../../../src/main/remotes/RemoteServers.ts";
import { tempDir } from "../../helpers/tempDir.ts";

async function serversFile(
  t: TestContext
): Promise<string> {
  return path.join(await tempDir(t, "desktop-servers-"), "servers.json");
}

describe("RemoteServers", () => {
  it("keeps the saved servers across a restart", async(t) => {
    const file = await serversFile(t);
    const servers = new RemoteServers(file);

    const team = await servers.add({
      label: " Team ",
      url: "https://studio.example.com/team"
    });
    const dev = await servers.add({
      label: "Dev",
      url: "http://localhost:5173"
    });
    await servers.update(team.id, {
      label: "Team studio",
      url: "https://studio.example.com/team/"
    });
    await servers.remove(dev.id);

    const reopened = new RemoteServers(file);
    assert.deepEqual(await reopened.list(), [{
      id: team.id,
      label: "Team studio",
      url: "https://studio.example.com/team/"
    }]);
    assert.equal((await reopened.address(team.id)).origin, "https://studio.example.com");
  });

  it("refuses a blank label, an unsafe URL and a URL saved twice", async(t) => {
    const servers = new RemoteServers(await serversFile(t));
    const team = await servers.add({
      label: "Team",
      url: "https://studio.example.com/"
    });

    await assert.rejects(
      servers.add({ label: "  ", url: "https://other.example.com/" }),
      RemoteServersError
    );
    await assert.rejects(
      servers.add({ label: "Plain", url: "http://other.example.com/" }),
      ServerAddressError
    );
    await assert.rejects(
      servers.add({ label: "Again", url: "https://studio.example.com" }),
      RemoteServersError
    );
    await servers.update(team.id, {
      label: "Renamed",
      url: "https://studio.example.com/"
    });
    await assert.rejects(servers.remove("gone"), RemoteServersError);
    assert.deepEqual(
      (await servers.list()).map((server) => server.label),
      ["Renamed"]
    );
  });

  it("announces each removal", async(t) => {
    const servers = new RemoteServers(await serversFile(t));
    const team = await servers.add({
      label: "Team",
      url: "https://studio.example.com/team/"
    });
    const art = await servers.add({
      label: "Art",
      url: "https://studio.example.com/art/"
    });
    let changes = 0;
    servers.on("changed", () => changes++);

    await servers.remove(team.id);
    await servers.remove(art.id);
    assert.equal(changes, 2);
  });

  it("refuses a corrupt list instead of replacing it", async(t) => {
    const file = await serversFile(t);
    await fs.writeFile(file, "{ not json");

    await assert.rejects(new RemoteServers(file).list(), JsonFileError);
    assert.equal(await fs.readFile(file, "utf8"), "{ not json");
  });
});
