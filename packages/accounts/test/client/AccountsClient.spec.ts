// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AVATAR_MAX_BYTES,
  AccountsClient,
  InvalidPasswordError,
  prehashPassword
} from "#src/index.ts";
import { setPasswordHashing } from "#src/node.ts";

// CONSTANTS
const kAlice = {
  id: "a1",
  username: "Alice",
  owner: true,
  role: "admin"
};

function stubClient(
  replies: Response[],
  invitation?: string
) {
  const requests: Request[] = [];
  const client = new AccountsClient({
    url: "http://studio.local/api/accounts/",
    invitation,
    fetch: async(input, init) => {
      requests.push(new Request(input, init));

      return replies.shift() ?? assert.fail("the client sent a request");
    }
  });

  return {
    client,
    requests
  };
}

describe("AccountsClient", () => {
  test("sends pre-hashed credentials with its invitation, and reads each status", async() => {
    const { client, requests } = stubClient([
      Response.json({ account: kAlice }),
      Response.json({}, { status: 202 }),
      Response.json({ account: kAlice }),
      Response.json({ account: kAlice }),
      Response.json({}, { status: 202 })
    ], "invited");
    const password = await prehashPassword("Alice", "correct horse");

    assert.deepEqual(await client.register("Alice", "correct horse", { masterPassword: "sesame" }), {
      status: "active",
      account: kAlice
    });
    assert.deepEqual(await client.register("Alice", "correct horse", { invitation: "other" }), {
      status: "pending"
    });
    assert.deepEqual(await client.login("Alice", "correct horse"), kAlice);
    assert.deepEqual(await client.join(), {
      status: "active",
      account: kAlice
    });
    assert.deepEqual(await client.join(), { status: "pending" });

    const body = {
      username: "Alice",
      password,
      invitation: "invited"
    };
    assert.deepEqual(
      await Promise.all(requests.map(async(request) => [
        `${request.method} ${new URL(request.url).pathname}`,
        await request.json()
      ])),
      [
        ["POST /api/accounts/register", { ...body, masterPassword: "sesame" }],
        ["POST /api/accounts/register", { ...body, invitation: "other" }],
        ["POST /api/accounts/login", body],
        ["POST /api/accounts/join", { invitation: "invited" }],
        ["POST /api/accounts/join", { invitation: "invited" }]
      ]
    );
  });

  test("reads a missing session as null and any other failure as an error", async() => {
    const { client, requests } = stubClient([
      Response.json({ code: "unauthenticated" }, { status: 401 }),
      Response.json({ code: "account-pending", message: "wait" }, { status: 403 }),
      new Response("<html>", { status: 502, statusText: "Bad Gateway" }),
      Response.json({ account: kAlice }),
      new Response(null, { status: 204 })
    ]);

    assert.equal(await client.me(), null);
    await assert.rejects(client.me(), {
      status: 403,
      code: "account-pending",
      message: "wait"
    });
    await assert.rejects(client.join(), {
      status: 502,
      code: "unknown",
      message: "Bad Gateway"
    });
    await client.replaceAvatar(new Blob(["png"], { type: "image/png" }));
    await client.logout();

    assert.deepEqual(
      requests.slice(2).map(({ method, headers }) => [method, headers.get("content-type")]),
      [["POST", null], ["PUT", "image/png"], ["POST", null]]
    );
  });

  test("confirms the signed-in account's password, sent as its pre-hash", async() => {
    const { client, requests } = stubClient([
      Response.json({ account: kAlice }),
      Response.json({ confirmation: "proof" })
    ]);

    assert.equal(await client.confirm("correct horse"), "proof");
    const { method, url } = requests[1];
    assert.deepEqual([method, new URL(url).pathname], ["POST", "/api/accounts/confirm"]);
    assert.deepEqual(await requests[1].json(), {
      password: await prehashPassword(kAlice.username, "correct horse")
    });
  });

  test("checks the password length and the avatar size before sending anything", async() => {
    const { client } = stubClient([]);

    await assert.rejects(client.register("Alice", "1234567"), InvalidPasswordError);
    await assert.rejects(
      client.replaceAvatar(new Blob([new Uint8Array(AVATAR_MAX_BYTES + 1)])),
      { code: "payload-too-large" }
    );
  });
});

describe("prehashPassword", () => {
  test("derives one 256-bit digest per username, whatever its casing", async() => {
    const digest = await prehashPassword("Alice", "correct horse");

    assert.match(digest, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(await prehashPassword("aLiCe", "correct horse"), digest);
    assert.notEqual(await prehashPassword("Bob", "correct horse"), digest);
  });

  test("keeps the production digest that registered accounts sign in with", async(t) => {
    t.after(() => setPasswordHashing("weak"));
    setPasswordHashing("production");

    assert.equal(
      await prehashPassword("Alice", "correct horse"),
      "HH_7MI5nAywZFHmO7IxR7p-VewF8M3zD7L-nLpSQxIg"
    );
  });
});
