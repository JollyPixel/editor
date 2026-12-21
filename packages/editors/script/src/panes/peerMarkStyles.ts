// Import Third-party Dependencies
import { css } from "lit";

export const PEER_MARK_STYLES = css`
  .selection,
  .caret {
    position: absolute;
  }

  .selection {
    opacity: 0.25;
  }

  .caret {
    width: 0;
    border-inline-start: 2px solid;
  }

  .caret span {
    position: absolute;
    bottom: 100%;
    left: -2px;
    padding: 0 4px;
    border-radius: 3px 3px 3px 0;
    color: #fff;
    font-family: var(--jolly-font-family);
    font-size: 10px;
    font-style: normal;
    font-weight: normal;
    line-height: 14px;
    white-space: nowrap;
  }
`;
