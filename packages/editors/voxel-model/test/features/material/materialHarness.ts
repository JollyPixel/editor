// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  MaterialSurface,
  type AddMaterialOptions
} from "@jolly-pixel/asset.voxel-model/client";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { createEditorHistory } from "#src/features/history/index.ts";
import {
  MATERIAL_PRESETS,
  type MaterialPreset
} from "#src/features/material/library/materialPresets.ts";
import { MaterialLibraryController } from "#src/features/material/library/MaterialLibraryController.ts";
import { MaterialSurfaceController } from "#src/features/material/surface/MaterialSurfaceController.ts";
import type { DeleteResult } from "#src/shared/dialogs/DeleteDialog.ts";
import {
  MaterialFocusStore,
  PresenceStore,
  ViewSettingsStore
} from "#src/state/index.ts";
import { createHost } from "../../fixtures/host.ts";
import { createModelFixture } from "../../fixtures/model.ts";
import { modelAccess } from "../../fixtures/modelAccess.ts";

// CONSTANTS
export const GLASS_SURFACE = MaterialSurface.create({ opacity: 0.4 });

export function createMaterialHarness() {
  const fixture = createModelFixture();
  const { document } = fixture;
  const prompts: unknown[][] = [];
  const answers = {
    delete: null as DeleteResult | null,
    clipboard: null as string | null
  };
  const controller = new MaterialLibraryController(createHost(), {
    promptDelete(context) {
      prompts.push(["delete", context]);

      return Promise.resolve(answers.delete);
    },
    beginRename: (id) => void prompts.push(["rename", id]),
    choosePreset(choose, point) {
      prompts.push(["preset", point]);
      choose(preset("metal"));
    },
    writeClipboard(text) {
      answers.clipboard = text;

      return Promise.resolve();
    },
    readClipboard: () => Promise.resolve(answers.clipboard)
  });
  const surface = new MaterialSurfaceController(createHost());
  const editing = {
    ...fixture,
    access: modelAccess(),
    history: createEditorHistory({ document }),
    materialFocus: new MaterialFocusStore(),
    presence: new PresenceStore(),
    view: new ViewSettingsStore(new Preferences())
  };
  controller.attach(editing);
  surface.attach(editing);

  function addMaterial(
    name: string,
    options: Omit<AddMaterialOptions, "name"> = {}
  ): string {
    const id = document.addMaterial({ name, ...options });
    assert.ok(id !== null);

    return id;
  }
  const glass = addMaterial("Glass", { surface: GLASS_SURFACE });
  const metal = addMaterial("Metal");
  const actions: string[] = [];
  document.on("change", ({ command }) => actions.push(command.action));

  return {
    ...editing,
    controller,
    surface,
    prompts,
    answers,
    actions,
    addMaterial,
    glass,
    metal,
    names: () => Array.from(document.tree.materials.values(), ({ name }) => name),
    stored: (id: string) => document.tree.materials.material(id)?.surface,
    drop: (
      id: string,
      targetId: string,
      where: "above" | "below"
    ) => controller.handleReparent(new CustomEvent("jolly-reparent", {
      detail: { movedIds: [id], targetId, where }
    }))
  };
}

export function preset(
  id: string
): MaterialPreset {
  const found = MATERIAL_PRESETS.find((item) => item.id === id);
  assert.ok(found);

  return found;
}
