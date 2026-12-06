// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  GateServer,
  IdentityStore,
  PageBundle,
  StudioSignIn,
  type OAuthProvider
} from "../src/index.ts";
import {
  PAGE_BUILD,
  PUBLIC_URL,
  readPageContent
} from "./helpers/gate.ts";

// CONSTANTS
const kBroken: OAuthProvider = {
  id: "broken",
  label: "Broken",
  authorizationUrl: (request) => new URL(`https://provider.test/?state=${request.state}`),
  identify: () => Promise.reject(new Error("SQLITE_BUSY in /srv/gate/identities.db"))
};

describe("GateServer failures", () => {
  test("answers an unexpected failure with a page that keeps its details to itself", async() => {
    await using gate = new GateServer({
      publicUrl: PUBLIC_URL,
      studio: new StudioSignIn({
        studioUrl: new URL("http://127.0.0.1:9/"),
        secret: "s".repeat(32),
        publicUrl: PUBLIC_URL
      }),
      identities: await IdentityStore.open(),
      pages: await PageBundle.read(PAGE_BUILD),
      providers: [kBroken]
    });
    const start = await gate.app.inject({ url: "/_gate/broken/start" });
    const state = new URL(start.headers.location ?? "").searchParams.get("state") ?? "";

    const callback = await gate.app.inject({
      url: `/_gate/broken/callback?code=granted&state=${state}`,
      headers: {
        cookie: start.cookies.map(({ name, value }) => `${name}=${value}`).join("; ")
      }
    });
    const { view } = readPageContent(callback.body);

    assert.equal(callback.statusCode, 502);
    assert.equal(view.kind === "message" && view.title, "Sign-in failed");
    assert.doesNotMatch(callback.body, /SQLITE_BUSY/u);
  });
});
