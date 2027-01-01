// Import Third-party Dependencies
import {
  AccountsClient,
  ACCOUNTS_URL_PATH,
  INVITATION_PARAM
} from "@jolly-pixel/accounts";
import {
  CATALOG_TIMEOUT_MS,
  CatalogShare,
  HOST_PARAMS,
  LocalPreferences,
  withOfflineFallback,
  type RoomSource
} from "@jolly-pixel/editor.host";
import {
  Client,
  connectWebSocket
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { StudioGuest } from "../accounts/StudioGuest.ts";
import {
  StudioSignedIn,
  type StudioSignInOptions
} from "../accounts/StudioSignedIn.ts";
import type { StudioUser } from "../accounts/StudioUser.ts";
import { StudioClients } from "../api/StudioClients.ts";
import type { PreferencesMirror } from "../preferences/PreferencesMirror.ts";
import { StudioProjectSettings } from "../project/StudioProjectSettings.ts";
import { HostedProject } from "../projects/HostedProject.ts";
import { PasswordDialog } from "../shell/account/PasswordDialog.ts";
import { withDialog } from "../shell/account/withDialog.ts";
import "../shell/account/SignInDialog.ts";

// CONSTANTS
const kGuestsFull = "No guest place is left. Sign in, or try again later.";

export interface StudioConnection {
  share: CatalogShare;
  rooms: RoomSource;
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
  const options: StudioSignInOptions = {
    accounts,
    signIn: (notice) => withDialog(
      document.createElement("studio-sign-in"),
      (dialog) => dialog.open(accounts, notice)
    ),
    api: StudioClients.at(document.baseURI, {
      confirm: () => PasswordDialog.ask(accounts)
    }),
    connect: (profile, socket) => new Client({
      profile,
      socket: () => connectWebSocket({
        url: socket
      })
    }),
    reload: () => location.reload(),
    preferencesMirror
  };
  const project = StudioProjectSettings.open(options.api.project);
  project.catch(() => undefined);
  const user = await StudioSignedIn.resume(options, project) ??
    await enterOrSignIn(accounts, options, project);
  const url = new URL(location.href);
  if (url.searchParams.has(INVITATION_PARAM)) {
    url.searchParams.delete(INVITATION_PARAM);
    history.replaceState(history.state, "", url);
  }

  return {
    share: await CatalogShare.open(user.client, {
      timeoutMs: CATALOG_TIMEOUT_MS
    }),
    rooms: user.client,
    editorQuery: {},
    user,
    hosted: HostedProject.at(document.baseURI)
  };
}

async function enterOrSignIn(
  accounts: AccountsClient,
  options: StudioSignInOptions,
  project: Promise<StudioProjectSettings>
): Promise<StudioSignedIn | StudioGuest> {
  if (accounts.invitation !== undefined) {
    return StudioSignedIn.signIn(options);
  }

  const admission = await StudioGuest.enter({
    accounts,
    connect: options.connect,
    preferences: new LocalPreferences().preferences,
    signIn: async() => {
      const outcome = await withDialog(
        document.createElement("studio-sign-in"),
        (dialog) => dialog.ask(accounts, "login")
      );

      return outcome.status === "active";
    },
    reload: options.reload
  }, project);

  return admission.status === "entered" ?
    admission.user :
    StudioSignedIn.signIn(
      options,
      admission.status === "full" ? kGuestsFull : null
    );
}

async function connectOffline(): Promise<StudioConnection> {
  const offline = await import("./offline.ts");

  return offline.connect();
}
