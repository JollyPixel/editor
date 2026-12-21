export interface InEyeStartDetail {
  personId: string;
}

export function inEyeStartEvent(
  personId: string
): CustomEvent<InEyeStartDetail> {
  return new CustomEvent<InEyeStartDetail>("in-eye-start", {
    bubbles: true,
    composed: true,
    detail: {
      personId
    }
  });
}

declare global {
  interface HTMLElementEventMap {
    "in-eye-start": CustomEvent<InEyeStartDetail>;
  }
}
