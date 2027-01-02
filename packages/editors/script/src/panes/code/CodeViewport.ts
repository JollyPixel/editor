// Import Third-party Dependencies
import type {
  ReactiveController,
  ReactiveControllerHost
} from "lit";

// Import Internal Dependencies
import { LineRange } from "../../text/LineRange.ts";
import type {
  LinePosition,
  TextLines
} from "../../text/TextLines.ts";

export interface CodeViewportElements {
  scroller(): HTMLElement | null;
  gutter(): HTMLElement | null;
  probe(): HTMLElement | null;
}

export interface CodePoint {
  readonly line: number;
  readonly visualColumn: number;
}

export interface CodeScroll {
  readonly line: number;
  readonly column: number;
}

export interface CodeLayout {
  readonly lines: TextLines;
  top(line: number): string;
}

// CONSTANTS
const kLineHeightProperty = "--script-line-height";
const kPaddingTop = 8;
const kPaddingTopProperty = "--script-padding-top";
const kOverscan = 8;
const kProbeLength = 10;
const kRevealMargin = 4;
const kTrailingLines = 4;
const kTrailingColumns = 4;

export class CodeViewport implements ReactiveController {
  #host: ReactiveControllerHost & HTMLElement;
  #elements: CodeViewportElements;
  #visible = new LineRange(0, 0);
  #charWidth = 0;
  #lineHeight: number;
  #probe: HTMLElement | null = null;
  #frame: number | null = null;
  #resize = new ResizeObserver(() => this.#measure());

  constructor(
    host: ReactiveControllerHost & HTMLElement,
    elements: CodeViewportElements,
    lineHeight: number
  ) {
    this.#lineHeight = lineHeight;
    this.#host = host;
    this.#elements = elements;
    host.addController(this);
  }

  hostConnected(): void {
    this.#host.style.setProperty(kLineHeightProperty, `${this.#lineHeight}px`);
    this.#host.style.setProperty(kPaddingTopProperty, `${kPaddingTop}px`);
    this.#resize.observe(this.#host);
    if (this.#probe !== null) {
      this.#resize.observe(this.#probe);
    }
  }

  hostDisconnected(): void {
    this.#resize.disconnect();
    if (this.#frame !== null) {
      cancelAnimationFrame(this.#frame);
      this.#frame = null;
    }
  }

  hostUpdated(): void {
    const probe = this.#elements.probe();
    if (probe !== null && probe !== this.#probe) {
      this.#probe = probe;
      this.#resize.observe(probe);
      this.#measure();
    }
  }

  set lineHeight(
    value: number
  ) {
    if (value === this.#lineHeight) {
      return;
    }

    const { scroll } = this;
    this.#lineHeight = value;
    this.#host.style.setProperty(kLineHeightProperty, `${value}px`);
    this.#host.requestUpdate();
    void this.#host.updateComplete.then(() => {
      this.#measure();
      this.scroll = scroll;
    });
  }

  get scroll(): CodeScroll {
    const scroller = this.#elements.scroller();
    if (scroller === null) {
      return {
        line: 0,
        column: 0
      };
    }

    return {
      line: Math.round(scroller.scrollTop / this.#lineHeight),
      column: this.#charWidth === 0 ?
        0 :
        Math.round(scroller.scrollLeft / this.#charWidth)
    };
  }

  set scroll(
    value: CodeScroll
  ) {
    const scroller = this.#elements.scroller();
    if (scroller !== null) {
      scroller.scrollTop = value.line * this.#lineHeight;
      scroller.scrollLeft = value.column * this.#charWidth;
    }
  }

  visible(
    lines: LineRange
  ): LineRange {
    return this.#visible.intersect(lines);
  }

  top(
    line: number
  ): string {
    return `${line * this.#lineHeight}px`;
  }

  height(
    lines: TextLines
  ): string {
    return this.top(lines.count + kTrailingLines);
  }

  width(
    lines: TextLines
  ): string {
    return `${lines.widest + kTrailingColumns}ch`;
  }

  pointAt(
    x: number,
    y: number
  ): CodePoint | null {
    if (this.#charWidth === 0 || x < 0 || y < 0) {
      return null;
    }

    return {
      line: Math.floor(y / this.#lineHeight),
      visualColumn: Math.floor(x / this.#charWidth)
    };
  }

  schedule(): void {
    if (this.#frame !== null) {
      return;
    }

    this.#frame = requestAnimationFrame(() => {
      this.#frame = null;
      this.#update();
    });
  }

  reveal(
    position: LinePosition,
    lines: TextLines
  ): void {
    const scroller = this.#elements.scroller();
    if (scroller === null) {
      return;
    }

    const top = position.line * this.#lineHeight;
    const bottom = kPaddingTop + top + this.#lineHeight;
    if (top < scroller.scrollTop) {
      scroller.scrollTop = top;
    }
    else if (bottom > scroller.scrollTop + scroller.clientHeight) {
      scroller.scrollTop = bottom - scroller.clientHeight;
    }

    const margin = this.#charWidth * kRevealMargin;
    const left = lines.visualColumn(position) * this.#charWidth;
    const gutter = this.#elements.gutter()?.offsetWidth ?? 0;
    const visibleWidth = scroller.clientWidth - gutter - margin;
    if (left < scroller.scrollLeft) {
      scroller.scrollLeft = Math.max(left - margin, 0);
    }
    else if (left > scroller.scrollLeft + visibleWidth) {
      scroller.scrollLeft = left - visibleWidth;
    }
  }

  #measure(): void {
    const width = this.#probe?.getBoundingClientRect().width ?? 0;
    if (width > 0) {
      this.#charWidth = width / kProbeLength;
    }
    this.schedule();
  }

  #update(): void {
    const scroller = this.#elements.scroller();
    if (scroller === null) {
      return;
    }

    const scrollTop = scroller.scrollTop - kPaddingTop;
    const visible = new LineRange(
      Math.max(Math.floor(scrollTop / this.#lineHeight) - kOverscan, 0),
      Math.ceil((scrollTop + scroller.clientHeight) / this.#lineHeight) + kOverscan
    );
    if (!visible.equals(this.#visible)) {
      this.#visible = visible;
      this.#host.requestUpdate();
    }
  }
}
