// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import { repeat } from "lit/directives/repeat.js";
import {
  EnvironmentSwitch,
  type EnvironmentChange,
  type EnvironmentFile,
  type EnvironmentFogKind,
  type EnvironmentSection,
  type EnvironmentSkyKind
} from "@jolly-pixel/asset.environment/client";
import {
  SubscriptionController,
  type JollyChangeDetail,
  type JollyOption
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/checkbox";
import "@jolly-pixel/ui/elements/color";
import "@jolly-pixel/ui/elements/folder";
import "@jolly-pixel/ui/elements/number";
import "@jolly-pixel/ui/elements/select";

// Import Internal Dependencies
import type { EnvironmentEdits } from "../editing/EnvironmentEdits.ts";

type ChangeEvent<TValue> = CustomEvent<JollyChangeDetail<TValue>>;

interface FieldEdits<TValue> {
  readOnly: boolean;
  preview(value: TValue): void;
  commit(value: TValue): void;
}

type ChoiceEdits<TValue> = Pick<FieldEdits<TValue>, "readOnly" | "commit">;

interface NumberRange {
  min: number;
  max?: number;
  step: number;
}

interface SectionForm {
  key: string;
  label: string;
  render(edits: EnvironmentEdits): TemplateResult;
}

// CONSTANTS
const kSections: readonly EnvironmentSection[] = [
  "sky",
  "sun",
  "ambient",
  "reflections",
  "fog",
  "toneMapping",
  "glow",
  "voxel"
];
const kSectionForms = {
  sky: { key: "sky", label: "Sky", render: renderSky },
  sun: { key: "sun", label: "Sun", render: renderSun },
  ambient: { key: "ambient", label: "Ambient", render: renderAmbient },
  reflections: { key: "reflections", label: "Reflections", render: renderReflections },
  fog: { key: "fog", label: "Fog", render: renderFog },
  toneMapping: { key: "tone-mapping", label: "Tone mapping", render: renderToneMapping },
  glow: { key: "glow", label: "Glow", render: renderGlow },
  voxel: { key: "voxel", label: "Voxel lighting", render: renderVoxel }
} satisfies Record<EnvironmentSection, SectionForm>;
const kSkyKinds: JollyOption<EnvironmentSkyKind>[] = [
  { value: "none", label: "None" },
  { value: "color", label: "Color" },
  { value: "day", label: "Day" },
  { value: "night", label: "Night" }
];
const kReflectionKinds: JollyOption<EnvironmentFile["reflections"]["kind"]>[] = [
  { value: "none", label: "None" },
  { value: "room", label: "Room" }
];
const kFogKinds: JollyOption<EnvironmentFogKind>[] = [
  { value: "none", label: "None" },
  { value: "linear", label: "Linear" },
  { value: "exp2", label: "Exponential" }
];
const kToneMappings: JollyOption<EnvironmentFile["toneMapping"]["kind"]>[] = [
  { value: "none", label: "None" },
  { value: "neutral", label: "Neutral" },
  { value: "aces", label: "ACES Filmic" },
  { value: "agx", label: "AgX" }
];
const kFalloffs: JollyOption<EnvironmentFile["voxel"]["blockLightFalloff"]>[] = [
  { value: "wide", label: "Wide" },
  { value: "focused", label: "Focused" }
];

export class EnvironmentPanel extends LitElement {
  #edits = new SubscriptionController<EnvironmentEdits>(this, (edits) => [
    edits.subscribe("change", () => this.requestUpdate())
  ]);

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-row-gap, 4px);

      --jolly-label-width: 12ch;
    }
  `;

  static override properties = {
    sections: {
      converter: (value: string | null) => (value === null ? kSections : parseSections(value))
    }
  };

  declare sections: readonly EnvironmentSection[];

  constructor() {
    super();

    this.sections = kSections;
  }

  get edits(): EnvironmentEdits | null {
    return this.#edits.current;
  }

  set edits(
    edits: EnvironmentEdits
  ) {
    this.#edits.attach(edits);
  }

  override render(): TemplateResult | typeof nothing {
    const edits = this.#edits.current;
    if (edits === null) {
      return nothing;
    }

    const shown = new Set(this.sections);

    return html`${repeat(
      kSections.filter((section) => shown.has(section)),
      (section) => section,
      (section) => folder(kSectionForms[section], edits)
    )}`;
  }
}

function parseSections(
  value: string
): EnvironmentSection[] {
  const tokens = new Set(value.split(/\s+/u));

  return kSections.filter((section) => tokens.has(section));
}

function renderSky(
  edits: EnvironmentEdits
): TemplateResult {
  const { sky } = edits.file;

  return html`
    ${select("Sky", kSkyKinds, sky.kind, choiceEdits(edits, (kind) => edits.commit({
      sky: EnvironmentSwitch.sky(sky, kind)
    })))}
    ${sky.kind === "color" ?
      colorField("Color", sky.color, editField(sectionEdits(edits, "sky"), sky, "color")) :
      nothing}
  `;
}

function renderSun(
  edits: EnvironmentEdits
): TemplateResult {
  const { sun } = edits.file;

  return html`
    <jolly-checkbox
      label="Sun"
      .value=${sun !== null}
      ?readonly=${!edits.editable}
      @jolly-change=${(event: ChangeEvent<boolean>) => edits.commit({
        sun: EnvironmentSwitch.sun(sun, event.detail.value)
      })}
    ></jolly-checkbox>
    ${sun === null ? nothing : sunFields(sun, sectionEdits(edits, "sun"))}
  `;
}

function renderAmbient(
  edits: EnvironmentEdits
): TemplateResult {
  const { ambient } = edits.file;
  const ambientEdits = sectionEdits(edits, "ambient");

  return html`
    ${colorField("Sky", ambient.skyColor, editField(ambientEdits, ambient, "skyColor"))}
    ${colorField("Ground", ambient.groundColor, editField(ambientEdits, ambient, "groundColor"))}
    ${numberField(
      "Intensity",
      ambient.intensity,
      { min: 0, step: 0.05 },
      editField(ambientEdits, ambient, "intensity")
    )}
  `;
}

function renderReflections(
  edits: EnvironmentEdits
): TemplateResult {
  const { reflections } = edits.file;

  return html`
    ${select("Map", kReflectionKinds, reflections.kind, choiceEdits(edits, (kind) => edits.commit({
      reflections: { ...reflections, kind }
    })))}
    ${numberField(
      "Intensity",
      reflections.intensity,
      { min: 0, step: 0.05 },
      editField(sectionEdits(edits, "reflections"), reflections, "intensity")
    )}
  `;
}

function renderFog(
  edits: EnvironmentEdits
): TemplateResult {
  const { fog } = edits.file;

  return html`
    ${select("Fog", kFogKinds, fog.kind, choiceEdits(edits, (kind) => edits.commit({
      fog: EnvironmentSwitch.fog(fog, kind)
    })))}
    ${fogFields(fog, sectionEdits(edits, "fog"))}
  `;
}

function renderToneMapping(
  edits: EnvironmentEdits
): TemplateResult {
  const { toneMapping } = edits.file;

  return html`
    ${select("Curve", kToneMappings, toneMapping.kind, choiceEdits(edits, (kind) => edits.commit({
      toneMapping: { ...toneMapping, kind }
    })))}
    ${numberField(
      "Exposure",
      toneMapping.exposure,
      { min: 0, step: 0.05 },
      editField(sectionEdits(edits, "toneMapping"), toneMapping, "exposure")
    )}
  `;
}

function renderGlow(
  edits: EnvironmentEdits
): TemplateResult {
  const { glow } = edits.file;

  return html`
    <jolly-checkbox
      label="Bloom"
      .value=${glow !== null}
      ?readonly=${!edits.editable}
      @jolly-change=${(event: ChangeEvent<boolean>) => edits.commit({
        glow: EnvironmentSwitch.glow(glow, event.detail.value)
      })}
    ></jolly-checkbox>
    ${glow === null ? nothing : glowFields(glow, sectionEdits(edits, "glow"))}
  `;
}

function renderVoxel(
  edits: EnvironmentEdits
): TemplateResult {
  const { voxel } = edits.file;

  return html`
    ${select(
      "Block light",
      kFalloffs,
      voxel.blockLightFalloff,
      choiceEdits(edits, (blockLightFalloff) => edits.commit({
        voxel: { ...voxel, blockLightFalloff }
      }))
    )}
    ${numberField(
      "Shadow fill",
      voxel.shadowFill,
      { min: 0, step: 0.05 },
      editField(sectionEdits(edits, "voxel"), voxel, "shadowFill")
    )}
  `;
}

function sectionEdits<TSection extends EnvironmentSection>(
  edits: EnvironmentEdits,
  key: TSection
): FieldEdits<NonNullable<EnvironmentChange[TSection]>> {
  return {
    readOnly: !edits.editable,
    preview: (value) => edits.preview({ [key]: value }),
    commit: (value) => edits.commit({ [key]: value })
  };
}

function choiceEdits<TValue>(
  edits: EnvironmentEdits,
  commit: (value: TValue) => void
): ChoiceEdits<TValue> {
  return {
    readOnly: !edits.editable,
    commit
  };
}

function sunFields(
  sun: NonNullable<EnvironmentFile["sun"]>,
  edits: FieldEdits<NonNullable<EnvironmentFile["sun"]>>
): TemplateResult {
  return html`
    ${colorField("Color", sun.color, editField(edits, sun, "color"))}
    ${numberField(
      "Intensity",
      sun.intensity,
      { min: 0, step: 0.05 },
      editField(edits, sun, "intensity")
    )}
    ${numberField(
      "Azimuth",
      sun.azimuth,
      { min: -180, max: 180, step: 1 },
      editField(edits, sun, "azimuth")
    )}
    ${numberField(
      "Elevation",
      sun.elevation,
      { min: -90, max: 90, step: 1 },
      editField(edits, sun, "elevation")
    )}
  `;
}

function fogFields(
  fog: EnvironmentFile["fog"],
  edits: FieldEdits<EnvironmentFile["fog"]>
): TemplateResult | typeof nothing {
  if (fog.kind === "none") {
    return nothing;
  }

  const color = colorField("Color", fog.color, editField(edits, fog, "color"));
  if (fog.kind === "exp2") {
    return html`
      ${color}
      ${numberField(
        "Density",
        fog.density,
        { min: 0, step: 0.001 },
        editField(edits, fog, "density")
      )}
    `;
  }

  return html`
    ${color}
    ${numberField("Near", fog.near, { min: 0, step: 0.5 }, editField(edits, fog, "near"))}
    ${numberField("Far", fog.far, { min: 0, step: 0.5 }, editField(edits, fog, "far"))}
  `;
}

function glowFields(
  glow: NonNullable<EnvironmentFile["glow"]>,
  edits: FieldEdits<NonNullable<EnvironmentFile["glow"]>>
): TemplateResult {
  return html`
    ${numberField(
      "Strength",
      glow.strength,
      { min: 0, step: 0.05 },
      editField(edits, glow, "strength")
    )}
    ${numberField(
      "Radius",
      glow.radius,
      { min: 0, max: 1, step: 0.05 },
      editField(edits, glow, "radius")
    )}
  `;
}

function folder(
  form: SectionForm,
  edits: EnvironmentEdits
): TemplateResult {
  return html`
    <jolly-folder
      key=${form.key}
      label=${form.label}
      storage-key=${`environment:folder:${form.key}`}
      flush
    >
      ${form.render(edits)}
    </jolly-folder>
  `;
}

function select<TValue extends string>(
  label: string,
  options: JollyOption<TValue>[],
  value: TValue,
  edits: ChoiceEdits<TValue>
): TemplateResult {
  return html`
    <jolly-select
      label=${label}
      .options=${options}
      .value=${value}
      ?readonly=${edits.readOnly}
      @jolly-change=${(event: ChangeEvent<TValue>) => edits.commit(event.detail.value)}
    ></jolly-select>
  `;
}

function numberField(
  label: string,
  value: number,
  range: NumberRange,
  edits: FieldEdits<number>
): TemplateResult {
  return html`
    <jolly-number
      label=${label}
      .min=${range.min}
      .max=${range.max ?? Number.POSITIVE_INFINITY}
      .step=${range.step}
      .value=${value}
      ?readonly=${edits.readOnly}
      @jolly-input=${(event: ChangeEvent<number>) => edits.preview(event.detail.value)}
      @jolly-change=${(event: ChangeEvent<number>) => edits.commit(event.detail.value)}
    ></jolly-number>
  `;
}

function colorField(
  label: string,
  value: string,
  edits: FieldEdits<string>
): TemplateResult {
  return html`
    <jolly-color
      label=${label}
      .value=${value}
      ?readonly=${edits.readOnly}
      @jolly-input=${(event: ChangeEvent<string>) => edits.preview(event.detail.value)}
      @jolly-change=${(event: ChangeEvent<string>) => edits.commit(event.detail.value)}
    ></jolly-color>
  `;
}

function editField<TObject extends object, TKey extends keyof TObject>(
  edits: FieldEdits<NoInfer<TObject>>,
  object: TObject,
  key: TKey
): FieldEdits<TObject[TKey]> {
  return {
    readOnly: edits.readOnly,
    preview: (value) => edits.preview({ ...object, [key]: value }),
    commit: (value) => edits.commit({ ...object, [key]: value })
  };
}

customElements.define("jolly-environment-panel", EnvironmentPanel);

declare global {
  interface HTMLElementTagNameMap {
    "jolly-environment-panel": EnvironmentPanel;
  }
}
