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
  confirmationReplySchema,
  failureReplySchema,
  guestReplySchema,
  type ConfirmationBody,
  type CredentialsBody,
  type JoinBody,
  type RegistrationBody
} from "../http/routes.schema.ts";
import type { Guest } from "../guest/Guest.ts";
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
  /**
   * Token of an invitation link, sent with every registration, sign-in and
   * join so the account becomes a member with the invitation's role.
   */
  invitation?: string;
}

type RequestBody =
  | Blob
  | ConfirmationBody
  | CredentialsBody
  | JoinBody
  | RegistrationBody;

export class AccountsRoutesClient<TAccount extends Account> {
  readonly url: URL;
  readonly invitation: string | undefined;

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
    this.invitation = options.invitation;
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
      masterPassword: options.masterPassword,
      invitation: options.invitation ?? this.invitation
    });
    if (response.status === kAccepted) {
      return {
        status: "pending"
      };
    }

    return {
      status: "active",
      account: this.#parse(await response.json())
    };
  }

  async login(
    username: string,
    password: string
  ): Promise<TAccount> {
    return this.#account(
      "login",
      {
        ...await credentialsBody(username, password),
        invitation: this.invitation
      }
    );
  }

  async join(): Promise<RegistrationResult<TAccount>> {
    const response = await this.#request(
      "join",
      this.invitation === undefined ? undefined : { invitation: this.invitation }
    );
    if (response.status === kAccepted) {
      return {
        status: "pending"
      };
    }

    return {
      status: "active",
      account: this.#parse(await response.json())
    };
  }

  async logout(): Promise<void> {
    await this.#request("logout");
  }

  async me(): Promise<TAccount | null> {
    try {
      return await this.#account("me");
    }
    catch (error) {
      if (error instanceof AccountsRequestError && error.status === kUnauthorized) {
        return null;
      }
      throw error;
    }
  }

  async enterAsGuest(): Promise<Guest> {
    const response = await this.#request("guest");

    return guestReplySchema.parse(await response.json()).guest;
  }

  async confirm(
    password: string
  ): Promise<string> {
    const { username } = await this.#account("me");
    const credentials = await credentialsBody(username, password);
    const response = await this.#request("confirm", {
      password: credentials.password
    });
    const { confirmation } = confirmationReplySchema.parse(await response.json());

    return confirmation;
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
    body?: RequestBody
  ): Promise<TAccount> {
    const response = await this.#request(route, body);

    return this.#parse(await response.json());
  }

  async #request(
    route: AccountsRouteName,
    body?: RequestBody
  ): Promise<Response> {
    const { method, path } = ACCOUNTS_ROUTES[route];
    const response = await this.#fetch(
      new URL(path, this.url),
      {
        method,
        credentials: "same-origin",
        ...requestBody(body)
      }
    );
    if (!response.ok) {
      const failure = failureReplySchema.safeParse(
        await response.json().catch(() => null)
      );
      throw new AccountsRequestError(
        response.status,
        failure.data?.code ?? "unknown",
        failure.data?.message ?? response.statusText
      );
    }

    return response;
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
