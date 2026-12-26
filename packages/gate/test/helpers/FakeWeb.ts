// Import Node.js Dependencies
import { createHash } from "node:crypto";

// Import Third-party Dependencies
import Fastify, {
  type FastifyReply,
  type FastifyRequest
} from "fastify";

// Import Internal Dependencies
import { randomToken } from "../../src/index.ts";

// CONSTANTS
export const CLIENT = {
  clientId: "gate-client",
  clientSecret: "gate-client-secret"
};
export const INVITED_PROJECT = "/p/invited/";
const kRelayedHeaders = ["authorization", "content-type", "x-forwarded-proto"];

export type ProviderAccount = Record<string, unknown>;

interface Grant {
  account: ProviderAccount;
  authorization: URLSearchParams;
}

type Form = Record<string, string>;

export class FakeWeb implements AsyncDisposable {
  static async listen(
    studioUrl: URL
  ): Promise<FakeWeb> {
    const web = new FakeWeb(studioUrl);
    web.url = new URL(await web.#app.listen({ port: 0, host: "127.0.0.1" }));

    return web;
  }

  declare url: URL;

  #studioUrl: URL;
  #grants = new Map<string, Grant>();
  #tokens = new Map<string, ProviderAccount>();
  #app = Fastify({ forceCloseConnections: true });

  private constructor(
    studioUrl: URL
  ) {
    this.#studioUrl = studioUrl;
    this.#app.addContentTypeParser(
      "application/x-www-form-urlencoded",
      { parseAs: "string" },
      (_request, body, done) => done(null, Object.fromEntries(new URLSearchParams(String(body))))
    );
    this.#app.post<{ Body: Form; }>("/github/token", async({ body }, reply) => {
      const grant = this.#redeem(body, reply);
      const token = randomToken();
      this.#tokens.set(token, grant?.account ?? {});

      return grant === null ? { error: "bad_verification_code" } : { access_token: token };
    });
    this.#app.post<{ Body: Form; }>("/google/token", async({ body }, reply) => {
      const grant = this.#redeem(body, reply);

      return grant === null || body.grant_type !== "authorization_code" ?
        reply.code(400).send({ error: "invalid_grant" }) :
        { id_token: this.#idToken(grant) };
    });
    this.#app.get("/github/api/user", async(request) => this.#findAccount(request));
    this.#app.get("/github/api/user/emails", async(request) => this.#findAccount(request)?.emails ?? []);
    this.#app.all("/*", async(request, reply) => this.#relay(request, reply));
  }

  approve(
    location: string,
    account: ProviderAccount
  ): URL {
    const authorization = new URL(location).searchParams;
    const code = randomToken();
    this.#grants.set(code, { account, authorization });
    const callback = new URL(authorization.get("redirect_uri") ?? "");
    callback.searchParams.set("code", code);
    callback.searchParams.set("state", authorization.get("state") ?? "");

    return callback;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.#app.close();
  }

  #redeem(
    form: Form,
    reply: FastifyReply
  ): Grant | null {
    if (form.code === "dropped") {
      reply.raw.destroy();
    }
    const grant = this.#grants.get(form.code);
    this.#grants.delete(form.code);
    const challenge = createHash("sha256").update(form.code_verifier).digest("base64url");
    const accepted = form.client_id === CLIENT.clientId &&
      form.client_secret === CLIENT.clientSecret &&
      form.redirect_uri === grant?.authorization.get("redirect_uri") &&
      challenge === grant.authorization.get("code_challenge");

    return accepted ? grant : null;
  }

  #idToken(
    grant: Grant
  ): string {
    const claims = {
      iss: this.url.origin,
      aud: CLIENT.clientId,
      exp: Math.floor(Date.now() / 1000) + 3600,
      nonce: grant.authorization.get("nonce"),
      ...grant.account
    };

    return `header.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.signature`;
  }

  #findAccount(
    request: FastifyRequest
  ): ProviderAccount | undefined {
    return this.#tokens.get(request.headers.authorization?.replace("Bearer ", "") ?? "");
  }

  async #relay(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<unknown> {
    const pathname = request.url.replace(INVITED_PROJECT, "/");
    if (pathname.startsWith("/p/dropped/")) {
      return reply.raw.destroy();
    }
    if (pathname.startsWith("/p/garbled/")) {
      return {};
    }
    if (pathname.startsWith("/p/")) {
      return reply.code(404).send({ code: "not-found" });
    }
    const answer = await fetch(new URL(pathname, this.#studioUrl), {
      method: request.method,
      headers: kRelayedHeaders.map((name) => [name, String(request.headers[name])]),
      body: JSON.stringify(request.body)
    });

    return reply
      .code(answer.status)
      .header("set-cookie", answer.headers.getSetCookie())
      .send(await answer.json());
  }
}
