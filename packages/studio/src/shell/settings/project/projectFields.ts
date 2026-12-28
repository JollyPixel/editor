// Import Third-party Dependencies
import type { JoinMode } from "@jolly-pixel/accounts";
import {
  BUILT_IN_PHYSICS_ENGINES,
  type BuiltInPhysicsEngine,
  type FrameRateMode,
  type PhysicsEngine,
  type PhysicsPackage
} from "@jolly-pixel/game";
import {
  LAYER_NAME_MAX_LENGTH,
  type AuditSection,
  type LayersSection,
  type SnapshotSection
} from "@jolly-pixel/server";
import type { JollyOption } from "@jolly-pixel/ui";

// CONSTANTS
const kMillisecondsPerSecond = 1_000;
const kDecimal = new Intl.NumberFormat("en", {
  maximumFractionDigits: 1,
  useGrouping: false
});
const kBuiltInPhysicsLabels: Readonly<Record<BuiltInPhysicsEngine, string>> = {
  rapier: "Rapier",
  box3d: "Box3D (experimental)"
};
const kWrittenAtOnce = "Written to disk as soon as an edit lands.";

export interface CaptionedOption<TValue> extends JollyOption<TValue> {
  caption: string;
}

export interface NumberSetting<TKey extends string, TValue> {
  key: TKey;
  label: string;
  caption(value: TValue): string;
}

export const JOIN_OPTIONS: readonly CaptionedOption<JoinMode>[] = [
  {
    value: "request",
    label: "Ask an admin",
    caption: "A newcomer waits until an admin approves the request in " +
      "Invitations, with a role, or denies it."
  },
  {
    value: "open",
    label: "Join at once",
    caption: "A newcomer joins at once with the default role."
  },
  {
    value: "invite",
    label: "By invitation",
    caption: "A newcomer joins only with an invitation link, or once an " +
      "admin adds the account with /users invite."
  }
];

export const FRAME_RATE_OPTIONS: readonly CaptionedOption<FrameRateMode>[] = [
  {
    value: "adaptive",
    label: "Adaptive",
    caption: "Renders at the display rate and halves it while frames keep " +
      "missing the refresh."
  },
  {
    value: "display",
    label: "Display rate",
    caption: "Always renders at the display rate, even when frames miss. " +
      "For benchmarks and demos."
  },
  {
    value: "capped",
    label: "Capped",
    caption: "Renders at most Max FPS frames per second."
  }
];

export const SNAPSHOT_FIELDS: readonly NumberSetting<keyof SnapshotSection, number>[] = [
  {
    key: "delay",
    label: "Delay",
    caption: (milliseconds) => (milliseconds === 0 ?
      kWrittenAtOnce :
      `Written to disk ${formatDuration(milliseconds)} after the last edit.`)
  },
  {
    key: "maxDelay",
    label: "Max delay",
    caption: (milliseconds) => (milliseconds === 0 ?
      kWrittenAtOnce :
      "An asset edited without pause is written at least every " +
      `${formatDuration(milliseconds)}.`)
  }
];

export const RETENTION_FIELDS: readonly NumberSetting<keyof AuditSection, number | null>[] = [
  {
    key: "keepRowsDays",
    label: "Keep entries",
    caption: (days) => (keepsForever(days) ?
      "Entries are kept forever." :
      `Entries older than ${formatDays(days)} are deleted.`)
  },
  {
    key: "keepVersionsDays",
    label: "Keep versions",
    caption: (days) => (keepsForever(days) ?
      "Versions are kept forever." :
      `Versions older than ${formatDays(days)} are deleted; the entry and ` +
      "named tags stay.")
  }
];

export function optionCaption<TValue>(
  options: readonly CaptionedOption<TValue>[],
  value: TValue
): string {
  return options.find((option) => option.value === value)?.caption ?? "";
}

export function sceneCaption(
  start: string | null
): string {
  return start === null ?
    "Play (F5) runs the scene of the active tab." :
    "Play (F5) starts the game from this scene.";
}

export function stepCaption(
  fixedFps: number
): string {
  const step = kDecimal.format(kMillisecondsPerSecond / fixedFps);

  return `Physics steps at this rate: one step every ${step} ms.`;
}

export function smoothPacingCaption(
  smoothPacing: boolean
): string {
  return smoothPacing ?
    "Frame times snap to the display refresh, so pixel-snapped motion " +
    "does not stutter." :
    "Frame times follow the clock; pixel-snapped motion may stutter.";
}

export function renameLayer(
  layers: LayersSection,
  set: keyof LayersSection,
  layer: number,
  name: string
): LayersSection {
  const names = Array.from(
    { length: Math.max(layers[set].length, layer + 1) },
    (_, index) => layers[set][index] ?? ""
  );
  names[layer] = name.trim().slice(0, LAYER_NAME_MAX_LENGTH);
  while (names.length > 0 && names.at(-1) === "") {
    names.pop();
  }

  return {
    ...layers,
    [set]: names
  };
}

function keepsForever(
  days: number | null
): days is 0 | null {
  return days === null || days === 0;
}

function formatDays(
  days: number
): string {
  return days === 1 ? "1 day" : `${days} days`;
}

function formatDuration(
  milliseconds: number
): string {
  return milliseconds < kMillisecondsPerSecond ?
    `${milliseconds} ms` :
    `${kDecimal.format(milliseconds / kMillisecondsPerSecond)} s`;
}

export function physicsEngineOptions(
  selected: PhysicsEngine,
  packages: Iterable<PhysicsPackage>
): JollyOption<PhysicsEngine>[] {
  const options: JollyOption<PhysicsEngine>[] = BUILT_IN_PHYSICS_ENGINES.map(
    (engine) => {
      return {
        value: engine,
        label: kBuiltInPhysicsLabels[engine]
      };
    }
  );
  for (const { name, label } of packages) {
    options.push({
      value: name,
      label
    });
  }
  if (!options.some(({ value }) => value === selected)) {
    options.push({
      value: selected,
      label: `${selected} (not installed)`
    });
  }

  return options;
}
