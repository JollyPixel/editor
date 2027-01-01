// Import Third-party Dependencies
import type {
  AssetRow,
  ChoiceOption,
  ComponentProblem,
  ComponentSignals,
  DeclaredProperty,
  FormRow,
  ReferenceRow
} from "@jolly-pixel/asset.scene/contract";
import {
  ASSET_PROPERTY_TYPES,
  SCENE_PROPERTY_TYPES,
  scriptPropertySlot,
  type ScriptData
} from "@jolly-pixel/ecs";
import {
  SCRIPT_ASSET_TYPES
} from "@jolly-pixel/backend.three";
import type {
  ScriptBehavior,
  ScriptOutline
} from "@jolly-pixel/scripting";

// CONSTANTS
export const MISSING_SCRIPT: ComponentProblem<ScriptData> = {
  message: "No script picked; the game skips this component."
};
const kNoBehavior: ChoiceOption = {
  value: "",
  label: "None"
};

function pickedBehavior(
  data: ScriptData,
  outline: ScriptOutline | null
): ScriptBehavior | null {
  return outline?.behaviors.find(({ name }) => name === data.behavior) ?? null;
}

export function scriptForm(
  data: ScriptData,
  outline: ScriptOutline | null
): FormRow<ScriptData>[] {
  const behaviors = outline?.behaviors ?? [];
  const behavior = pickedBehavior(data, outline);
  const declared: DeclaredProperty[] = [];
  const assets: AssetRow[] = [];
  const references: ReferenceRow[] = [];
  for (const property of behavior?.properties ?? []) {
    if ("component" in property) {
      references.push({
        control: "reference",
        slot: scriptPropertySlot(property.key),
        label: property.label,
        component: property.component
      });
      continue;
    }

    const type = SCENE_PROPERTY_TYPES.find((known) => known === property.type);
    const assetType = ASSET_PROPERTY_TYPES.find((known) => known === property.type);
    if (type !== undefined) {
      declared.push({
        ...property,
        type
      });
    }
    else if (assetType !== undefined) {
      assets.push({
        control: "asset",
        slot: scriptPropertySlot(property.key),
        label: property.label,
        type: SCRIPT_ASSET_TYPES[assetType]
      });
    }
    else if (property.type === "Actor") {
      references.push({
        control: "reference",
        slot: scriptPropertySlot(property.key),
        label: property.label
      });
    }
  }

  return [
    behaviors.length === 0 ?
      {
        control: "text",
        path: ["behavior"],
        label: "Behavior"
      } :
      {
        control: "choice",
        path: ["behavior"],
        label: "Behavior",
        options: behaviorOptions(data.behavior, behaviors.map(({ name }) => name))
      },
    {
      control: "properties",
      path: ["properties"],
      label: "Properties",
      declared: behavior === null ? undefined : declared
    },
    ...assets,
    ...references
  ];
}

function behaviorOptions(
  current: string,
  names: readonly string[]
): ChoiceOption[] {
  const options = names.map((name) => {
    return {
      value: name,
      label: name
    };
  });
  if (current !== "" && !names.includes(current)) {
    options.push({
      value: current,
      label: `${current} (missing)`
    });
  }

  return [kNoBehavior, ...options];
}

export function scriptSignals(
  data: ScriptData,
  outline: ScriptOutline | null
): ComponentSignals | null {
  if (outline === null) {
    return null;
  }
  const behavior = pickedBehavior(data, outline);

  return {
    signals: behavior?.signals ?? [],
    methods: behavior?.methods ?? []
  };
}

export function scriptRequirements(
  data: ScriptData,
  outline: ScriptOutline | null
): readonly string[] {
  return pickedBehavior(data, outline)?.requires ?? [];
}

export function scriptProblems(
  data: ScriptData,
  outline: ScriptOutline | null
): ComponentProblem<ScriptData>[] {
  if (outline === null || pickedBehavior(data, outline) !== null) {
    return [];
  }

  const [only, ...others] = outline.behaviors;
  if (only === undefined) {
    return [
      {
        message: "The script has no behavior; the game skips this component. " +
          "Export a class that extends Behavior."
      }
    ];
  }

  const message = data.behavior === "" ?
    "No behavior picked; the game skips this component." :
    `The script has no "${data.behavior}" behavior; the game skips this component.`;

  return [
    others.length > 0 ? { message } : {
      message,
      fix: {
        label: `Use ${only.name}`,
        data: { behavior: only.name },
        automatic: only.certain
      }
    }
  ];
}

export function scriptClassNames(
  data: ScriptData,
  outline: ScriptOutline | null
): readonly string[] {
  return [data.behavior, ...pickedBehavior(data, outline)?.bases ?? []];
}
