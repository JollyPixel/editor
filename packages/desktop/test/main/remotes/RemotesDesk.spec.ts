// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import {
  describe,
  it,
  type TestContext
} from "node:test";

// Import Internal Dependencies
import { RemoteServers } from "../../../src/main/remotes/RemoteServers.ts";
import { RemotesDesk } from "../../../src/main/remotes/RemotesDesk.ts";
import { remotePartition } from "../../../src/main/sessions/partitions.ts";
import { FakeStudioWindows } from "../../helpers/FakeStudioWindows.ts";
import { tempDir } from "../../helpers/tempDir.ts";

// CONSTANTS
const kOrigin = "https://studio.example.com";

async function remotesDesk(
  t: TestContext
): Promise<{ desk: RemotesDesk; windows: FakeStudioWindows; forgotten: string[]; }> {
  const directory = await tempDir(t, "desktop-remotes-");
  const windows = new FakeStudioWindows();
  const forgotten: string[] = [];
  const desk = new RemotesDesk({
    servers: new RemoteServers(path.join(directory, "servers.json")),
    windows,
    async forgetSession(origin) {
      forgotten.push(origin);
    }
  });

  return {
    desk,
    windows,
    forgotten
  };
}

describe("RemotesDesk", () => {
  it("opens a remote in the session of its origin", async(t) => {
    const { desk, windows } = await remotesDesk(t);
    const team = await desk.add({
      label: "Team",
      url: `${kOrigin}/team`
    });

    await desk.open(team.id);

    assert.deepEqual(windows.opened, [
      [`${kOrigin}/team/`, remotePartition(kOrigin)]
    ]);
  });

  it("forgets the session of an origin once no saved remote uses it", async(t) => {
    const { desk, forgotten } = await remotesDesk(t);
    const team = await desk.add({
      label: "Team",
      url: `${kOrigin}/team/`
    });
    const art = await desk.add({
      label: "Art",
      url: `${kOrigin}/art/`
    });

    await desk.remove(team.id);
    assert.deepEqual(forgotten, []);
    await desk.remove(art.id);
    assert.deepEqual(forgotten, [kOrigin]);
  });
});
