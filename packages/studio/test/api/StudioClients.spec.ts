// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ACCOUNTS_URL_PATH,
  AccountsClient,
  INVITATION_PARAM
} from "@jolly-pixel/accounts";
import { readAssetArchive } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { WORKSPACE_STUDIO } from "../../node/workspace.ts";
import { ApiEndpoint } from "../../src/api/ApiEndpoint.ts";
import { MissingRouteParamError } from "../../src/api/errors/MissingRouteParamError.ts";
import { StudioClients } from "../../src/api/StudioClients.ts";
import { StudioAgentTokens } from "../../src/golem/StudioAgentTokens.ts";
import { StudioInvitations } from "../../src/invitations/StudioInvitations.ts";
import { KindOptionsDraft } from "../../src/project/KindOptionsDraft.ts";
import {
  serveBackend,
  signIn
} from "../helpers/studioBackend.ts";

// CONSTANTS
const kPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAA" +
  "EklEQVQImWP4z8CAFWEXHbQSACj/P8FTKqelAAAAAElFTkSuQmCC",
  "base64"
);

function refusal(
  status: number,
  message?: string
) {
  return {
    name: "ApiRequestError",
    status,
    ...(message === undefined ? {} : { message })
  };
}

describe("ApiEndpoint", () => {
  test("encodes route params, leaves out undefined queries and types a bare blob as binary", async() => {
    const sent: unknown[] = [];
    const endpoint = new ApiEndpoint({
      url: "http://localhost/api/",
      fetch: async(url, init) => {
        sent.push([String(url), Object.fromEntries(new Headers(init?.headers))]);

        return new Response("down", { status: 503, statusText: "Unavailable" });
      }
    });
    const route = { method: "PUT", path: ":id/image" } as const;

    await assert.rejects(endpoint.send(route, {
      params: { id: "a/b" },
      query: { size: 8, view: undefined },
      body: new Blob(["png"])
    }), refusal(503, "Unavailable"));
    await assert.rejects(endpoint.send(route), MissingRouteParamError);
    assert.deepEqual(sent, [
      ["http://localhost/api/a%2Fb/image?size=8", { "content-type": "application/octet-stream" }]
    ]);
  });
});

describe("StudioClients", () => {
  test("shows an admin who changed what, newest first, and exports it as CSV", async() => {
    await using backend = await serveBackend();
    const admin = await signIn(backend, "Alice");
    const member = await signIn(backend, "Bob");
    const settings = await admin.project.read();
    const kinds = KindOptionsDraft.from(settings.kinds).toJSON();
    await admin.project.replace({
      revision: settings.revision,
      sections: {
        kinds: {
          ...kinds,
          "@jolly-pixel/asset.voxel-map": { voxelmap: { chunkSize: 8 } }
        }
      }
    });

    const { rows } = await admin.audit.page();
    const download = await admin.audit.export({ category: "accounts" });
    const [header, ...lines] = (await download.blob.text()).trimEnd().split("\r\n");

    assert.deepEqual(
      rows.slice(0, 3).map((row) => `${row.actor.name} ${row.type}`),
      ["Alice settings", "Bob account", "Alice account"]
    );
    assert.ok(rows[0].type === "settings");
    assert.deepEqual(rows[0].before, kinds);
    assert.deepEqual((await admin.audit.actors()).map(({ name }) => name), ["Alice", "Bob"]);
    assert.equal(download.fileName, "audit.csv");
    assert.equal(header, "Started,Ended,Actor,Actor kind,Category,Event,Asset,Details");
    assert.deepEqual(
      lines.map((line) => line.split(",").slice(2, 6).join(" ")),
      ["Bob user accounts account registered", "Alice user accounts account registered"]
    );
    await assert.rejects(member.audit.page(), refusal(403));
  });

  test("creates, draws and revokes agent tokens, keeping the list on an unreadable image", async() => {
    await using backend = await serveBackend();
    const { agentTokens } = await signIn(backend, "Alice");
    const tokens = new StudioAgentTokens(agentTokens);
    const builder = await tokens.create("Builder");
    const helper = await tokens.create("Helper");
    assert.ok(builder !== null && helper !== null);

    await tokens.replaceAvatar(builder.token.id, new Blob([kPng], { type: "image/png" }));
    const [drawn] = tokens.tokens;
    assert.equal(tokens.error, null);
    assert.ok(drawn.avatar);
    assert.deepEqual(tokens.tokens, [drawn, helper.token]);

    await tokens.replaceAvatar(helper.token.id, new Blob(["not an image"]));
    assert.equal(tokens.errorCode, "invalid-avatar");
    assert.deepEqual(tokens.tokens, [drawn, helper.token]);

    await tokens.disconnect(drawn.id);
    await tokens.revoke(drawn.id);
    assert.deepEqual(tokens.tokens, [helper.token]);
    await tokens.load();
    assert.deepEqual(tokens.tokens.map(({ name }) => name), ["Helper"]);
  });

  test("gives a link to the project that registers one account with the invited role", async() => {
    await using backend = await serveBackend({ join: "invite" });
    const { invitations: client } = await signIn(backend, "Alice");
    const invitations = new StudioInvitations(
      client,
      `${backend.url.href}?tab=settings#general`
    );

    const created = await invitations.create({ role: "member", email: null });
    const revoked = await invitations.create({ role: "spectator", email: null });
    assert.ok(created !== null && revoked !== null);
    const token = new URL(created.url).searchParams.get(INVITATION_PARAM) ?? "";
    assert.equal(created.url, `${backend.url.href}?${INVITATION_PARAM}=${token}`);
    await invitations.revoke(revoked.invitation.id);
    assert.deepEqual(invitations.invitations, [created.invitation]);

    const registration = await new AccountsClient({
      url: new URL(`.${ACCOUNTS_URL_PATH}`, backend.url),
      fetch: backend.browser().fetch,
      invitation: token
    }).register("Bob", "p".repeat(43));
    assert.ok(registration.status === "active");
    assert.equal(registration.account.role, "member");

    await invitations.load();
    assert.deepEqual(invitations.invitations, []);
  });

  test("keeps each account's preferences apart and refuses what the descriptors refuse", async() => {
    await using backend = await serveBackend();
    const { preferences: alice } = await signIn(backend, "Alice");
    const { preferences: bob } = await signIn(backend, "Bob");

    assert.deepEqual(
      await alice.replace("studio", { theme: "dark", density: "default" }),
      { theme: "dark" }
    );
    for (const [scope, overrides, status] of [
      ["studio", { theme: "sepia" }, 400],
      ["studio", { retired: true }, 400],
      ["missing", {}, 404]
    ] as const) {
      await assert.rejects(alice.replace(scope, overrides), refusal(status));
    }
    assert.deepEqual(await alice.list(), new Map([["studio", { theme: "dark" }]]));
    assert.deepEqual(await bob.list(), new Map());
  });

  test("downloads every project asset as one importable archive", async() => {
    await using backend = await serveBackend({ defaultRole: "spectator" });
    const owner = await signIn(backend, "Alice");
    const spectator = await signIn(backend, "Bob");

    const download = await owner.archive.download();
    const archive = readAssetArchive(
      new Uint8Array(await download.blob.arrayBuffer())
    ).unwrap();

    assert.equal(download.fileName, "project.zip");
    assert.equal(archive.root, undefined);
    assert.deepEqual(archive.missing, []);
    assert.deepEqual(
      archive.assets.map((asset) => asset.path).sort(),
      Object.keys(await WORKSPACE_STUDIO.seed()).sort()
    );
    await assert.rejects(
      spectator.archive.download(),
      refusal(403, "this role cannot export the project")
    );
    await assert.rejects(
      owner.archive.downloadGame("reachable"),
      refusal(409, "the project has no default scene: set one before exporting the game")
    );
  });

  test("answers 401 without a session", async() => {
    await using backend = await serveBackend();
    const { archive, preferences } = StudioClients.at(backend.url, { confirm: async() => null });

    await assert.rejects(archive.download(), refusal(401));
    await assert.rejects(preferences.list(), refusal(401));
  });
});
