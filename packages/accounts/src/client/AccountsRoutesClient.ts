// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import {
  AVATAR_MAX_BYTES,
  type Account
} from "../account/Account.ts";
import {
  ACCOUNTS_ROUTES,
  type AccountsRouteName
} from "../http/routes.ts";
import {
  failureReplySchema,
  type CredentialsBody,
  type RegistrationBody
} from "../http/routes.schema.ts";
import { AccountsRequestError } from "./errors/AccountsRequestError.ts";
import type { RegisterOptions } from "../registration/RegisterOptions.ts";
import type { RegistrationResult } from "../registration/RegistrationResult.ts";
import {
  credentialsBody,
  newCredentialsBody
} from "./credentialsBody.ts";

// CONSTANTS
const kAccepted = 202;
const kUnauthorized = 401;
const kBytesPerMegabyte = 1_024 * 1_024;

export interface AccountsClientOptions {
  /**
   * Base URL of the accounts handler, with a trailing slash.
   */
  url: string | URL;
  /**
   * @default globalThis.fetch
   */
  fetch?: typeof fetch;
}

type RequestBody = Blob | CredentialsBody | RegistrationBody;

export class AccountsRoutesClient<TAccount extends Account> {
  readonly url: URL;

  #fetch: typeof fetch;
  #parse: (reply: unknown) => TAccount;

  constructor(
    options: AccountsClientOptions,
    account: z.ZodType<TAccount>
  ) {
    const reply = z.object({
      account
    });
    this.url = new URL(options.url);
    this.#fetch = options.fetch ?? globalThis.fetch.bind(
      globalThis
    );
    this.#parse = (body) => reply.parse(body).account;
  }

  async register(
    username: string,
    password: string,
    options: RegisterOptions = {}
  ): Promise<RegistrationResult<TAccount>> {
    const credentials = await newCredentialsBody(username, password);
    const response = await this.#request("register", {
      ...credentials,
      masterPassword: options.masterPassword
    });
    if (response.status === kAccepted) {
      return {
        status: "pending"
      };
    }

    return {
      status: "active",
      account: await this.#accountFrom(response)
    };
  }

  async login(
    username: string,
    password: string
  ): Promise<TAccount> {
    return this.#account(
      "login",
      await credentialsBody(username, password)
    );
  }

  async join(): Promise<RegistrationResult<TAccount>> {
    const response = await this.#request("join");
    if (response.status === kAccepted) {
      return {
        status: "pending"
      };
    }

    return {
      status: "active",
      account: await this.#accountFrom(response)
    };
  }

  async logout(): Promise<void> {
    const response = await this.#request("logout");
    if (!response.ok) {
      throw await requestError(response);
    }
  }

  async me(): Promise<TAccount | null> {
    const response = await this.#request("me");
    if (response.status === kUnauthorized) {
      return null;
    }

    return this.#accountFrom(response);
  }

  async replaceAvatar(
    image: Blob
  ): Promise<TAccount> {
    if (image.size > AVATAR_MAX_BYTES) {
      throw new AccountsRequestError(
        413,
        "payload-too-large",
        `an avatar is at most ${AVATAR_MAX_BYTES / kBytesPerMegabyte} MB`
      );
    }

    return this.#account("replaceAvatar", image);
  }

  async #account(
    route: AccountsRouteName,
    body: RequestBody
  ): Promise<TAccount> {
    return this.#accountFrom(
      await this.#request(route, body)
    );
  }

  async #accountFrom(
    response: Response
  ): Promise<TAccount> {
    if (!response.ok) {
      throw await requestError(response);
    }

    return this.#parse(await response.json());
  }

  #request(
    route: AccountsRouteName,
    body?: RequestBody
  ): Promise<Response> {
    const { method, path } = ACCOUNTS_ROUTES[route];

    return this.#fetch(
      new URL(path, this.url),
      {
        method,
        credentials: "same-origin",
        ...requestBody(body)
      }
    );
  }
}

function requestBody(
  body: RequestBody | undefined
): Pick<RequestInit, "headers" | "body"> {
  if (body === undefined) {
    return {};
  }
  if (body instanceof Blob) {
    return {
      headers: {
        "content-type": body.type || "application/octet-stream"
      },
      body
    };
  }

  return {
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  };
}

async function requestError(
  response: Response
): Promise<AccountsRequestError> {
  const body = failureReplySchema.safeParse(
    await response.json().catch(() => null)
  );

  return new AccountsRequestError(
    response.status,
    body.data?.code ?? "unknown",
    body.data?.message ?? response.statusText
  );
}
