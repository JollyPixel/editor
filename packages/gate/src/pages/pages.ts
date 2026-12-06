// Import Third-party Dependencies
import { Username } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import {
  GATE_ROUTES,
  providerPath,
  withNext
} from "../GateRoutes.ts";
import type { OAuthProvider } from "../providers/OAuthProvider.ts";
import type {
  Refusal,
  UsernameInvalid,
  UsernameTaken
} from "../signin/Admissions.ts";
import { NextPath } from "../signin/NextPath.ts";
import type {
  LandingView,
  MessageView,
  RelayView,
  UsernameView
} from "./PageContent.ts";

export type Failure =
  | {
    reason:
      | Refusal
      | "too-many-requests"
      | "unknown-provider"
      | "sign-in-expired"
      | "foreign-form";
  }
  | {
    reason: "sign-in-cancelled" | "provider-failed";
    provider: string;
  };

export interface FailurePage {
  status: number;
  view: MessageView;
}

export type UsernameRejection = UsernameInvalid | UsernameTaken;

export interface UsernamePageOptions {
  provider: string;
  username: string;
  rejection?: UsernameRejection;
}

export function landingPage(
  providers: Iterable<Pick<OAuthProvider, "id" | "label">>,
  next: NextPath
): LandingView {
  return {
    kind: "landing",
    invited: next.invitationToken !== null,
    providers: Array.from(providers, (provider) => {
      return {
        id: provider.id,
        label: provider.label,
        href: withNext(providerPath(provider.id, "start"), next)
      };
    }),
    localHref: withNext(GATE_ROUTES.local, next)
  };
}

export function usernamePage(
  options: UsernamePageOptions
): UsernameView {
  return {
    kind: "username",
    provider: options.provider,
    username: options.username,
    error: rejectionMessage(options.rejection),
    action: GATE_ROUTES.username,
    minLength: Username.MIN_LENGTH,
    maxLength: Username.MAX_LENGTH
  };
}

export function relayPage(
  next: NextPath
): RelayView {
  return {
    kind: "relay",
    href: next.value
  };
}

export function failurePage(
  failure: Failure,
  destination = NextPath.HOME
): FailurePage {
  switch (failure.reason) {
    case "too-many-requests":
      return messagePage(429, "Too many requests", "Wait a minute, then try again.");
    case "unknown-provider":
      return messagePage(
        404,
        "Unknown sign-in",
        "This studio does not offer that way to sign in.",
        destination
      );
    case "sign-in-expired":
      return messagePage(
        400,
        "Sign-in expired",
        "This sign-in is no longer valid. Start again from the sign-in page."
      );
    case "foreign-form":
      return messagePage(403, "Sign-in refused", "This form was sent from another site.");
    case "sign-in-cancelled":
      return messagePage(
        400,
        "Sign-in cancelled",
        `${failure.provider} did not confirm who you are.`,
        destination
      );
    case "provider-failed":
      return messagePage(
        502,
        "Sign-in failed",
        `${failure.provider} did not confirm who you are. Try again in a moment.`,
        destination
      );
    case "invitation-required":
      return messagePage(
        403,
        "Invitation required",
        "This project accepts new people by invitation only. Ask one of its admins for an invitation."
      );
    case "invitation-not-found":
      return messagePage(
        404,
        "Invitation unavailable",
        "This invitation has expired, was already used or was revoked. " +
        "Ask the project's admins for a new one."
      );
    case "invitation-refused":
      return messagePage(
        403,
        "Invitation refused",
        "This invitation is for another email address. " +
        "Sign in with the GitHub or Google account it was sent to."
      );
    case "project-not-found":
      return messagePage(
        404,
        "Project not found",
        "This project does not exist, or its address changed. Check the link you were given."
      );
    case "password-only":
      return messagePage(
        403,
        "Sign-in refused",
        "This account cannot sign in this way. Use its JollyPixel password.",
        destination
      );
    case "unavailable":
      return messagePage(
        502,
        "Sign-in failed",
        "The studio could not sign you in. Try again in a moment.",
        destination
      );
    default:
      return failure satisfies never;
  }
}

function messagePage(
  status: number,
  title: string,
  message: string,
  back = NextPath.HOME
): FailurePage {
  return {
    status,
    view: {
      kind: "message",
      title,
      message,
      backHref: withNext(GATE_ROUTES.landing, back)
    }
  };
}

function rejectionMessage(
  rejection: UsernameRejection | undefined
): string | null {
  switch (rejection?.kind) {
    case undefined:
      return null;
    case "username-invalid":
      return `Choose another username: ${rejection.reason}.`;
    case "username-taken":
      return `"${rejection.username}" is taken. Choose another username.`;
    default:
      return rejection satisfies never;
  }
}
