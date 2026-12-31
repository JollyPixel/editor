// Import Third-party Dependencies
import { ConfirmationDeclinedError } from "@jolly-pixel/accounts";
import { errorMessage } from "@jolly-pixel/utils";

export interface StudioErrorDetail {
  message: string;
}

export class StudioErrorEvent extends CustomEvent<StudioErrorDetail> {
  static report(
    target: EventTarget,
    error: unknown,
    context?: string
  ): void {
    if (error instanceof ConfirmationDeclinedError) {
      return;
    }
    const reason = errorMessage(error);
    target.dispatchEvent(new StudioErrorEvent(
      context === undefined ? reason : `${context}: ${reason}`
    ));
  }

  constructor(
    message: string
  ) {
    super("studio-error", {
      bubbles: true,
      composed: true,
      detail: { message }
    });
  }
}

declare global {
  interface HTMLElementEventMap {
    "studio-error": StudioErrorEvent;
  }
}
