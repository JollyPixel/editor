// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  MenuSession,
  type TreeNode
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  AnimatePanelController,
  type AnimateSection
} from "#src/features/animation/AnimatePanelController.ts";
import type { NameDialogContext } from "#src/shared/dialogs/NameDialog.ts";
import type { DeleteContext } from "#src/shared/dialogs/DeleteDialog.ts";
import { createHost } from "../../fixtures/host.ts";
import {
  createAnimationFixture,
  runMenuItem
} from "./fixtures.ts";

export function createPanelHarness(
  ...options: Parameters<typeof createAnimationFixture>
) {
  const fixture = createAnimationFixture(...options);
  const names: (string | null)[] = [];
  const calls = {
    prompts: [] as NameDialogContext[],
    deletes: [] as DeleteContext[],
    archives: [] as string[],
    renames: [] as string[]
  };
  const dialogs = { confirmDelete: true };
  let menu = MenuSession.EMPTY;
  const controller = new AnimatePanelController(createHost(), {
    async promptName(context) {
      calls.prompts.push(context);
      const [name = context.defaultName] = names.splice(0, 1);

      return name === null ? null : { name };
    },
    async promptDelete(context) {
      calls.deletes.push(context);

      return dialogs.confirmDelete ? { deleteChildren: false } : null;
    },
    openMenu: (session) => {
      menu = session;
    },
    beginRename: (rowId) => void calls.renames.push(rowId)
  });
  const archives = {
    canImport: true,
    downloadAsset: async(assetId: string) => void calls.archives.push(`export ${assetId}`),
    pickAndImport: async(kind: string) => void calls.archives.push(`import ${kind}`)
  };
  controller.attach({ ...fixture, archives });
  const { actions } = controller;
  assert.ok(actions !== null);
  function row(
    label: string,
    setId?: string
  ) {
    const { ownClips, sharedSets } = controller.state;
    const found = [...ownClips, ...sharedSets, ...sharedSets.flatMap(({ children }) => children ?? [])]
      .find((node) => node.label === label && (setId === undefined || node.data?.setId === setId));
    assert.ok(found !== undefined, `no "${label}" row`);

    return found;
  }

  return {
    ...fixture,
    controller,
    actions,
    archives,
    calls,
    dialogs,
    names,
    row,
    menu: () => menu,
    pick: (label: string) => runMenuItem(menu, label),
    rowAction: (label: string, action: string, setId?: string) => runMenuItem(
      controller.rowMenu(row(label, setId).id),
      action
    ),
    sectionAction: (section: AnimateSection, action: string) => runMenuItem(
      controller.sectionMenu(section),
      action
    ),
    async addClips(
      target: string | null,
      ...clips: string[]
    ): Promise<void> {
      names.push(...clips);
      for (const _clip of clips) {
        await actions.newClip(target);
      }
    },
    ownLabels: () => clipLabels(controller.state.ownClips),
    sharedLabels: (index = 0) => clipLabels(controller.state.sharedSets[index]?.children ?? [])
  };
}

function clipLabels(
  nodes: readonly TreeNode<unknown>[]
): string[] {
  return nodes.map(({ label }) => label);
}
