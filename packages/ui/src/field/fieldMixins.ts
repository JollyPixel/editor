// Import Third-party Dependencies
import { css } from "lit";

export const fieldLabelGap = css`
  --jolly-field-label-offset: max(
    var(--jolly-field-label-gap, var(--jolly-space-1, 4px)),
    min(var(--jolly-gutter-width, 0px), var(--jolly-space-1, 4px))
  );
`;

export const fieldTextIndent = css`
  margin-inline-start: calc(
    var(--jolly-gutter-width, 0px) +
      var(--jolly-field-inset-start, var(--jolly-space-1, 4px)) +
      max(
        var(--jolly-field-label-gap, var(--jolly-space-1, 4px)),
        min(var(--jolly-gutter-width, 0px), var(--jolly-space-1, 4px))
      )
  );
`;

export const foldedFieldCaptions = css`
  --jolly-field-caption-display: none;
  --jolly-field-caption-hint-display: grid;
`;
