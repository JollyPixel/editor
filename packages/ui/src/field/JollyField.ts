// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult
} from "lit";
import { property } from "lit/decorators.js";

// Import Internal Dependencies
import { fieldStyles } from "./JollyField.styles.ts";
import {
  FieldDescription,
  fieldDescriptionStyles
} from "./FieldDescription.ts";
import type { FieldDescriptionDisplay } from "./descriptionPlacement.ts";
import {
  DEFAULT_STACK_BELOW,
  LabelStackController,
  type FieldLabelPosition
} from "./controllers/LabelStackController.ts";
import {
  DraftController,
  type DraftResult
} from "./controllers/DraftController.ts";
import { hiddenStyles } from "../theme/styles/hiddenStyles.ts";
import { emitFieldEvent } from "./events.ts";
import {
  isModified,
  lockHolder,
  splitPeerChips
} from "./predicates.ts";
import {
  isMixed,
  type FieldValue
} from "./mixed.ts";
import type { PresencePeer } from "../peer/PresencePeer.ts";
import type { SearchQuery } from "../core/search/SearchQuery.ts";
import type { Searchable } from "../core/search/Searchable.ts";
import { LockController } from "../peer/lock/LockController.ts";
import { resolveThemeToken } from "../theme/resolveThemeToken.ts";

import "../icon/Icon.ts";

// CONSTANTS
const kMaxChips = 3;
const kCheckedTags = new Set<string>();

export type FieldAlign = "start" | "end";

export type { FieldLabelPosition } from "./controllers/LabelStackController.ts";
export type { FieldDescriptionDisplay } from "./descriptionPlacement.ts";

export type { DraftResult } from "./controllers/DraftController.ts";

export abstract class JollyField<TValue> extends LitElement
  implements Searchable {
  static override styles = [
    fieldStyles,
    fieldDescriptionStyles,
    hiddenStyles
  ];

  @property({ type: String })
  declare label: string;

  @property({ type: String })
  declare description: string;

  @property({ attribute: false })
  declare value: FieldValue<TValue>;

  @property({ attribute: false })
  declare default: TValue | undefined;

  @property({ attribute: false })
  declare editors: readonly PresencePeer[];

  @property({ type: String, reflect: true })
  declare path: string | null;

  @property({ type: String })
  declare error: string | null;

  @property({ type: Boolean, reflect: true })
  declare disabled: boolean;

  @property({ type: Boolean, reflect: true })
  declare readonly: boolean;

  @property({ type: Boolean, reflect: true })
  declare colored: boolean;

  @property({ type: String, reflect: true })
  declare align: FieldAlign;

  @property({
    type: String,
    attribute: "label-position",
    reflect: true
  })
  declare labelPosition: FieldLabelPosition;

  @property({
    type: Number,
    attribute: "stack-below"
  })
  declare stackBelow: number;

  @property({
    type: String,
    attribute: "description-display",
    reflect: true
  })
  declare descriptionDisplay: FieldDescriptionDisplay;

  #draft = new DraftController<TValue>(this);
  #lock = new LockController(this);
  #description = new FieldDescription(this);

  constructor() {
    super();

    this.label = "";
    this.description = "";
    this.default = undefined;
    this.editors = [];
    this.path = null;
    this.error = null;
    this.disabled = false;
    this.readonly = false;
    this.colored = false;
    this.align = "start";
    this.labelPosition = "inline";
    this.stackBelow = DEFAULT_STACK_BELOW;
    this.descriptionDisplay = "block";
    new LabelStackController(this);
  }

  get lockedBy(): PresencePeer | null {
    return lockHolder(this.editors);
  }

  applySearch(
    query: SearchQuery
  ): number {
    return query.matches(this.label) ? 1 : 0;
  }

  protected abstract renderValue(): TemplateResult;

  protected get scrubbable(): boolean {
    return false;
  }

  protected get hasLabelColumn(): boolean {
    return this.label !== "";
  }

  protected valuesEqual(
    a: TValue,
    b: TValue
  ): boolean {
    return Object.is(a, b);
  }

  protected get modified(): boolean {
    return isModified(
      this.value,
      this.default,
      (a, b) => this.valuesEqual(a, b)
    );
  }

  protected get editable(): boolean {
    return !this.disabled && !this.readonly && this.lockedBy === null;
  }

  protected get mixed(): boolean {
    return isMixed(this.value);
  }

  protected get concreteValue(): TValue | undefined {
    return isMixed(
      this.value
    ) ? undefined : this.value;
  }

  protected get draftController(): DraftController<TValue> {
    return this.#draft;
  }

  protected commitDraft(
    parse: (text: string) => DraftResult<TValue> | null
  ): void {
    this.#draft.commit(
      parse,
      this.editable,
      (value) => this.emitChange(value)
    );
  }

  protected emitInput(
    value: TValue
  ): void {
    emitFieldEvent(
      this,
      "jolly-input",
      value
    );
  }

  protected emitChange(
    value: TValue
  ): void {
    this.#draft.clear();
    emitFieldEvent(
      this,
      "jolly-change",
      value
    );
  }

  protected get inputReadonly(): boolean {
    return this.readonly || this.lockedBy !== null;
  }

  protected get readonlyAria(): "true" | typeof nothing {
    return this.readonly ? "true" : nothing;
  }

  protected get lockedAria(): "true" | typeof nothing {
    return this.lockedBy === null ? nothing : "true";
  }

  protected get controlDescription(): string | typeof nothing {
    const parts: string[] = [];
    if (this.lockedBy !== null) {
      parts.push(`Held by ${this.lockedBy.displayName}`);
    }
    if (this.description !== "") {
      parts.push(this.description);
    }

    return parts.length === 0 ? nothing : parts.join(". ");
  }

  override connectedCallback(): void {
    super.connectedCallback();
    queueMicrotask(() => this.#warnWhenUnscoped());
  }

  protected override willUpdate(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("path")) {
      this.#lock.pathChanged();
    }

    const holder = this.lockedBy;

    this.toggleAttribute(
      "locked",
      holder !== null
    );
    this.toggleAttribute(
      "mixed",
      this.mixed
    );
    this.toggleAttribute(
      "unlabeled",
      !this.hasLabelColumn
    );
    this.toggleAttribute(
      "invalid",
      this.displayError !== null
    );
    this.toggleAttribute(
      "scrubbable",
      this.scrubbable
    );

    if (holder === null) {
      this.style.removeProperty(
        "--jolly-locked-ring"
      );
    }
    else {
      this.style.setProperty(
        "--jolly-locked-ring",
        holder.color
      );
    }
  }

  protected get displayError(): string | null {
    return this.#draft.error ?? this.error;
  }

  override render(): TemplateResult {
    const holder = this.lockedBy;
    const description = this.#description.render(
      {
        label: this.label,
        description: this.description,
        display: this.descriptionDisplay
      },
      this.hasLabelColumn
    );

    return html`
      <div
        class="row"
        data-tooltip=${holder === null ? nothing : `Held by ${holder.displayName}`}
      >
        <div class="leading">
          <span class="gutter"></span>
          <div class="label-cell">${description.hint}${description.label}${
            holder === null ? this.#renderPeers() : nothing
          }${this.#renderRevert()}</div>
        </div>
        <div class="content">
          <div class="value">${this.renderValue()}</div>
        </div>
      </div>
      ${description.block}
      ${this.#renderError()}
    `;
  }

  #renderRevert(): TemplateResult | typeof nothing {
    if (!this.modified || !this.editable) {
      return nothing;
    }

    return html`
      <button
        class="revert"
        type="button"
        title="Revert to default"
        aria-label="Revert to default"
        @click=${this.#onRevert}
      ><jolly-icon name="revert"></jolly-icon></button>
    `;
  }

  #onRevert(): void {
    if (this.default === undefined) {
      return;
    }

    this.emitChange(this.default);
  }

  #renderPeers(): TemplateResult | typeof nothing {
    const {
      shown,
      overflow
    } = splitPeerChips(this.editors, kMaxChips);
    if (shown.length === 0) {
      return nothing;
    }

    return html`
      <span class="peers">
        ${shown.map((peer) => html`
          <span
            class="chip"
            role="img"
            aria-label=${peer.displayName}
            data-tooltip=${peer.displayName}
            style="background: ${peer.color}; --jolly-peer-color: ${peer.color}"
          ></span>
        `)}
        ${overflow === 0 ? nothing : html`<span class="overflow">+${overflow}</span>`}
      </span>
    `;
  }

  #renderError(): TemplateResult | typeof nothing {
    const message = this.displayError;

    return message === null
      ? nothing
      : html`
        <p class="error" role="alert">
          <jolly-icon name="warning"></jolly-icon>
          <span>${message}</span>
        </p>
      `;
  }

  #warnWhenUnscoped(): void {
    if (!this.isConnected) {
      return;
    }

    const tag = this.localName;
    if (kCheckedTags.has(tag)) {
      return;
    }
    kCheckedTags.add(tag);

    const resolved = resolveThemeToken(this, "--jolly-surface");

    if (resolved === "") {
      console.warn(
        `[jolly-pixel/ui] <${tag}> has no theme scope host above it, so most tokens ` +
        "resolve to nothing. Apply themeStyles to an ancestor shadow root."
      );
    }
  }
}
