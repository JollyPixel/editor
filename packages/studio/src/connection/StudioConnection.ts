// Import Third-party Dependencies
import {
  AccountsClient,
  ACCOUNTS_URL_PATH,
  INVITATION_PARAM,
  type Member
} from "@jolly-pixel/accounts";
import {
  CATALOG_TIMEOUT_MS,
  CatalogShare,
  HOST_PARAMS,
  withOfflineFallback
} from "@jolly-pixel/editor.host";
import { DEFAULT_WEBSOCKET_PATH } from "@jolly-pixel/network";
import {
  Client,
  connectWebSocket
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { StudioSignedIn } from "../accounts/StudioSignedIn.ts";
import type { StudioUser } from "../accounts/StudioUser.ts";
import { StudioClients } from "../api/StudioClients.ts";
import type { PreferencesMirror } from "../preferences/PreferencesMirror.ts";
import { HostedProject } from "../projects/HostedProject.ts";
import "../shell/account/SignInDialog.ts";

export interface StudioConnection {
  share: CatalogShare;
  editorQuery: Readonly<Record<string, string>>;
  user: StudioUser;
  hosted: HostedProject | null;
}

export function connectStudio(
  preferencesMirror?: PreferencesMirror
): Promise<StudioConnection> {
  if (
    import.meta.env.MODE === "static" ||
      HOST_PARAMS.read().offline !== undefined
  ) {
    return connectOffline();
  }

  return withOfflineFallback({
    message: "The asset catalog is unreachable.",
    online: () => connectOnline(preferencesMirror),
    offline: connectOffline
  });
}

async function connectOnline(
  preferencesMirror: PreferencesMirror | undefined
): Promise<StudioConnection> {
  const accounts = new AccountsClient({
    url: new URL(`.${ACCOUNTS_URL_PATH}`, document.baseURI),
    invitation: new URL(location.href).searchParams.get(INVITATION_PARAM) ?? undefined
  });
  const user = await StudioSignedIn.open({
    accounts,
    signIn: () => signIn(accounts),
    api: StudioClients.at(document.baseURI),
    connect: (profile) => new Client({
      profile,
      socket: () => connectWebSocket({
        url: new URL(`.${DEFAULT_WEBSOCKET_PATH}`, document.baseURI)
      })
    }),
    reload: () => location.reload(),
    preferencesMirror
  });
  forgetInvitation();

  return {
    share: await CatalogShare.open(user.client, {
      timeoutMs: CATALOG_TIMEOUT_MS
    }),
    editorQuery: {},
    user,
    hosted: HostedProject.at(document.baseURI)
  };
}

function forgetInvitation(): void {
  const url = new URL(location.href);
  if (url.searchParams.has(INVITATION_PARAM)) {
    url.searchParams.delete(INVITATION_PARAM);
    history.replaceState(history.state, "", url);
  }
}

async function connectOffline(): Promise<StudioConnection> {
  const offline = await import("./offline.ts");

  return offline.connect();
}

async function signIn(
  accounts: AccountsClient
): Promise<Member> {
  const dialog = document.createElement("studio-sign-in");
  (document.querySelector("jolly-scope") ?? document.body).append(dialog);
  try {
    return await dialog.open(accounts);
  }
  finally {
    dialog.remove();
  }
}
