// Import Third-party Dependencies
import {
  css,
  html,
  type CSSResultGroup,
  type TemplateResult
} from "lit";
import { styleMap } from "lit/directives/style-map.js";

// Import Internal Dependencies
import type { PeerCaret } from "../../collaboration/ScriptCollaboration.ts";
import { LineRange } from "../../text/LineRange.ts";
import { PEER_MARK_STYLES } from "../peerMarkStyles.ts";
import type { CodeLayout } from "./CodeViewport.ts";

export const PEER_CARET_STYLES: CSSResultGroup = [
  PEER_MARK_STYLES,
  css`
    .selection,
    .caret {
      height: var(--script-line-height);
    }
  `
];

export function renderPeerCaret(
  layout: CodeLayout,
  { peer, caret }: PeerCaret
): TemplateResult {
  const head = layout.lines.position(caret.head);

  return html`
    <div
      class="caret"
      style=${styleMap({
        top: layout.top(head.line),
        left: `${layout.lines.visualColumn(head)}ch`,
        borderColor: peer.color
      })}
    ><span style=${styleMap({ background: peer.color })}>${peer.displayName}</span></div>
  `;
}

export function renderPeerSelection(
  layout: CodeLayout,
  visible: LineRange,
  { peer, caret }: PeerCaret
): TemplateResult[] {
  if (caret.collapsed) {
    return [];
  }

  const { lines } = layout;
  const start = lines.position(caret.start);
  const end = lines.position(caret.end);

  return visible.intersect(new LineRange(start.line, end.line)).map((line) => {
    const from = line === start.line ? lines.visualColumn(start) : 0;
    const to = line === end.line ? lines.visualColumn(end) : lines.visualWidth(line) + 1;

    return html`
      <div
        class="selection"
        style=${styleMap({
          top: layout.top(line),
          left: `${from}ch`,
          width: `${Math.max(to - from, 0)}ch`,
          background: peer.color
        })}
      ></div>
    `;
  });
}
