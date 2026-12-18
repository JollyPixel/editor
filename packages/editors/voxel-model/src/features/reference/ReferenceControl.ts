// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
  type TemplateResult
} from "lit";
import {
  ToolbarPopover,
  toolbarPopoverStyles
} from "@jolly-pixel/editor.host/ui";
import {
  REFERENCE_IMAGE_DEFAULTS,
  REFERENCE_IMAGE_LIMITS
} from "@jolly-pixel/asset.voxel-model/client";
import {
  SubscriptionController,
  type JollyChangeDetail
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/fields";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/number";
import "@jolly-pixel/ui/elements/slider";

// Import Internal Dependencies
import type {
  ReferenceImage,
  ReferenceImages,
  ReferencePlacement
} from "./ReferenceImages.ts";
import "./referenceIcons.ts";

// CONSTANTS
const kLabel = "Reference image";
const kMeasures = [
  {
    field: "height",
    label: "Size",
    limits: REFERENCE_IMAGE_LIMITS.height
  },
  {
    field: "x",
    label: "Offset X",
    limits: REFERENCE_IMAGE_LIMITS.offset
  },
  {
    field: "y",
    label: "Offset Y",
    limits: REFERENCE_IMAGE_LIMITS.offset
  }
] as const;

export type ReferenceControlImages = Pick<
  ReferenceImages,
  | "image"
  | "problem"
  | "editable"
  | "importable"
  | "choose"
  | "importImage"
  | "preview"
  | "change"
  | "remove"
  | "subscribe"
>;

export class ReferenceControl extends LitElement {
  static override properties: PropertyDeclarations = {
    images: { attribute: false }
  };

  static override styles = [
    toolbarPopoverStyles,
    css`
      :host {
        display: inline-flex;
        flex: none;
      }

      .trigger {
        justify-content: center;
        width: var(--jolly-control-height, var(--jolly-row-height, 20px));
        height: var(--jolly-control-height, var(--jolly-row-height, 20px));
        padding: 0;
        border-radius: 0;
        background: var(--jolly-control-bg, #2a313d);
      }

      .trigger[data-active] {
        background: var(--jolly-control-bg-focus);
      }

      .popover {
        width: 260px;
        padding: var(--jolly-space-2, 8px);
      }

      .hint,
      .problem {
        margin: 0;
        overflow-wrap: anywhere;
      }

      .problem {
        color: var(--jolly-ink-danger);
      }

      .actions {
        display: grid;
        grid-auto-columns: 1fr;
        grid-auto-flow: column;
        gap: var(--jolly-space-1, 4px);
      }
    `
  ];

  declare images: ReferenceControlImages | null;

  #source = new SubscriptionController<ReferenceControlImages>(
    this,
    (images) => [images.subscribe("change", () => this.requestUpdate())]
  );
  #popover = new ToolbarPopover(this, {
    openOnHover: {},
    closeOnHoverLeave: {
      keepWhileEditing: true
    }
  });

  constructor() {
    super();
    this.images = null;
  }

  override willUpdate(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("images") && this.images !== null) {
      this.#source.attach(this.images);
    }
  }

  override render(): TemplateResult | typeof nothing {
    const images = this.#source.current;
    if (images === null) {
      return nothing;
    }

    const { image, problem } = images;

    return html`
      ${this.#popover.renderTrigger({
        title: kLabel,
        content: html`<jolly-icon name="view-reference"></jolly-icon>`,
        tool: "reference",
        iconOnly: true,
        active: image?.shown ?? false
      })}
      ${this.#popover.renderPopover(kLabel, html`
        ${image === null ?
          html`<p class="hint muted">Show a drawing behind the model to build from.</p>` :
          this.#renderImage(images, image)}
        ${problem === null ? nothing : html`<p class="problem" role="alert">${problem}</p>`}
        <div class="actions">
          ${image === null ? this.#renderSources(images) : html`
            <jolly-button
              data-action="remove"
              icon="trash"
              variant="danger"
              ?disabled=${!images.editable}
              @click=${() => images.remove()}
            >Remove</jolly-button>
          `}
        </div>
      `)}
    `;
  }

  #renderSources(
    images: ReferenceControlImages
  ): TemplateResult {
    return html`
      <jolly-button
        data-action="choose"
        icon="folder"
        variant="accent"
        ?disabled=${!images.editable}
        @click=${() => void images.choose()}
      >Choose…</jolly-button>
      <jolly-button
        data-action="import"
        icon="import"
        variant="success"
        ?disabled=${!images.importable}
        @click=${() => void images.importImage()}
      >Import…</jolly-button>
    `;
  }

  #renderImage(
    images: ReferenceControlImages,
    image: ReferenceImage
  ): TemplateResult {
    const readonly = !images.editable;
    function sends<TField extends keyof ReferencePlacement>(
      edit: "preview" | "change",
      field: TField
    ) {
      return (event: CustomEvent<JollyChangeDetail<ReferencePlacement[TField]>>): void => {
        images[edit]({ [field]: event.detail.value });
      };
    }

    return html`
      <jolly-fields>
        <jolly-checkbox
          data-field="shown"
          label="Show"
          .value=${image.shown}
          ?readonly=${readonly}
          @jolly-change=${sends("change", "shown")}
        ></jolly-checkbox>
        ${kMeasures.map(({ field, label, limits }) => html`
          <jolly-number
            data-field=${field}
            label=${label}
            .min=${limits.min}
            .max=${limits.max}
            .step=${1}
            unit="%"
            .value=${image[field]}
            .default=${REFERENCE_IMAGE_DEFAULTS[field]}
            ?readonly=${readonly}
            @jolly-input=${sends("preview", field)}
            @jolly-change=${sends("change", field)}
          ></jolly-number>
        `)}
        <jolly-slider
          data-field="opacity"
          label="Opacity"
          .min=${REFERENCE_IMAGE_LIMITS.opacity.min}
          .max=${REFERENCE_IMAGE_LIMITS.opacity.max}
          .step=${0.05}
          .value=${image.opacity}
          .default=${REFERENCE_IMAGE_DEFAULTS.opacity}
          ?readonly=${readonly}
          @jolly-input=${sends("preview", "opacity")}
          @jolly-change=${sends("change", "opacity")}
        ></jolly-slider>
      </jolly-fields>
    `;
  }
}

customElements.define("jolly-model-editor-reference-control", ReferenceControl);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-model-editor-reference-control": ReferenceControl;
  }
}
