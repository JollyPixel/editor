// Import Third-party Dependencies
import type { ContextMenuEntry } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  HierarchyController,
  type HierarchyView
} from "#src/features/hierarchy/HierarchyController.ts";
import {
  PresenceStore,
  TabStore
} from "#src/state/index.ts";
import { createHierarchyFixture } from "../../fixtures/hierarchy.ts";
import { createHost } from "../../fixtures/host.ts";
import { modelShortcutLabels } from "../../fixtures/shortcuts.ts";

type Answer<TPrompt extends keyof HierarchyView> = Awaited<ReturnType<HierarchyView[TPrompt]>>;

export interface DialogAnswers {
  name?: Answer<"promptName">;
  duplicate?: Answer<"promptDuplicate">;
  delete?: Answer<"promptDelete">;
}

export function createHierarchyHarness(
  answers: DialogAnswers = {},
  fixture = createHierarchyFixture()
) {
  const calls = {
    name: [] as Parameters<HierarchyView["promptName"]>[0][],
    duplicate: [] as Parameters<HierarchyView["promptDuplicate"]>[0][],
    delete: [] as Parameters<HierarchyView["promptDelete"]>[0][],
    renamed: [] as string[],
    materialShown: 0,
    framed: [] as string[][],
    updates: 0
  };
  const host = {
    ...createHost(),
    requestUpdate: () => {
      calls.updates++;
    }
  };
  const controller = new HierarchyController(host, {
    promptName(context) {
      calls.name.push(context);

      return Promise.resolve(answers.name ?? null);
    },
    promptDuplicate(context) {
      calls.duplicate.push(context);

      return Promise.resolve(answers.duplicate ?? null);
    },
    promptDelete(context) {
      calls.delete.push(context);

      return Promise.resolve(answers.delete ?? null);
    },
    beginRename: (id) => void calls.renamed.push(id),
    showMaterial: () => void calls.materialShown++
  });
  const tab = new TabStore();
  const presence = new PresenceStore();
  controller.attach({
    ...fixture,
    presence,
    tab,
    shortcuts: modelShortcutLabels(),
    framing: { frame: (uuids) => void calls.framed.push([...uuids]) }
  });

  function menuItems(
    id: string | null,
    branch?: "shape" | "material-menu"
  ): readonly ContextMenuEntry[] {
    const { items } = controller.openMenu(id);
    const entry = items.find((item) => item !== "separator" && item.id === branch);

    return branch === undefined || entry === undefined || entry === "separator" ? items : entry.items ?? [];
  }

  return {
    ...fixture,
    controller,
    calls,
    tab,
    presence,
    labels: (...menu: Parameters<typeof menuItems>) => menuItems(...menu)
      .map((entry) => (entry === "separator" ? "-" : entry.label)),
    enabled: (...menu: Parameters<typeof menuItems>) => menuItems(...menu)
      .flatMap((entry) => (entry === "separator" || entry.disabled === true ? [] : [entry.label])),
    choose: (id: string | null, action: string) => controller.openMenu(id).run(action, { x: 0, y: 0 }),
    addSelected(name: string): string {
      const { uuid } = fixture.addBlock({ name });
      fixture.selection.select(uuid);

      return uuid;
    }
  };
}
