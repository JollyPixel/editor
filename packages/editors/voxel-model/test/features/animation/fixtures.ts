// Import Node.js Dependencies
import { after } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AnimationDocument,
  type AnimationKeyJSON
} from "@jolly-pixel/asset.voxel-animation/client";
import { BlockTransform } from "@jolly-pixel/asset.voxel-model/client";
import { RoomGrants } from "@jolly-pixel/network/client";
import { FakeRoom } from "@jolly-pixel/network/testing";
import type { MenuSession } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type {
  AnimationSetRecord,
  AnimationSetSource
} from "#src/features/animation/library/AnimationLibrary.ts";
import { createAnimation } from "#src/features/animation/createAnimation.ts";
import {
  animationScope,
  createEditorHistory
} from "#src/features/history/index.ts";
import {
  PresenceStore,
  TabStore
} from "#src/state/index.ts";
import { ANIMATION_SET_CAPABILITY_TABLE } from "#src/access/AnimationSetAccess.ts";
import { createModelFixture } from "../../fixtures/model.ts";
import { modelAccess } from "../../fixtures/modelAccess.ts";

// CONSTANTS
export const MENU_POINT = { x: 0, y: 0 };
const kWalk = { id: "walk", kind: "voxelanimation", name: "Walk" };
const kHumanoid = { id: "shared", kind: "voxelanimation", name: "Humanoid" };

export function createSetSource(
  records: AnimationSetRecord[] = [{ ...kHumanoid }]
) {
  const listeners = new Set<() => void>();
  const documents = new Map<string, AnimationDocument>();
  const rooms = new Map<string, FakeRoom>();
  function open<T>(
    opened: Map<string, T>,
    id: string,
    create: () => T
  ): T {
    const value = opened.get(id) ?? create();
    opened.set(id, value);

    return value;
  }
  const source = {
    opened: [] as string[],
    released: [] as string[],
    rights: { create: true, rename: true },
    failure: null as Error | null,
    document: (id: string) => open(documents, id, () => new AnimationDocument()),
    room: (id: string) => open(rooms, id, () => new FakeRoom()),
    notify: () => listeners.forEach((listener) => listener()),
    open(id: string) {
      source.opened.push(id);

      return {
        document: source.document(id),
        grants: new RoomGrants(source.room(id), ANIMATION_SET_CAPABILITY_TABLE),
        release: () => void source.released.push(id)
      };
    },
    async create(name: string) {
      if (source.failure !== null) {
        throw source.failure;
      }
      const record = { id: `set-${records.length + 1}`, kind: "voxelanimation", name };
      records.push(record);

      return { id: record.id, kind: record.kind };
    },
    createOwn: () => source.create("Robot"),
    async rename(id: string, name: string) {
      if (source.failure !== null) {
        throw source.failure;
      }
      Object.assign(records.find((record) => record.id === id) ?? {}, { name });
    },
    canCreate: () => source.rights.create,
    canRename: () => source.rights.rename,
    records: () => [...records],
    countUsers: (id: string) => (id === "shared" ? 3 : 1),
    subscribe(listener: () => void) {
      listeners.add(listener);

      return () => listeners.delete(listener);
    }
  } satisfies AnimationSetSource & Record<string, unknown>;

  return source;
}

export function createAnimationFixture(
  source = createSetSource()
) {
  const fixture = createModelFixture();
  const { document, blocks } = fixture;
  const access = modelAccess();
  const history = createEditorHistory({ document });
  const presence = new PresenceStore();
  const tab = new TabStore();
  const calls = { frames: 0 };
  const animation = createAnimation({
    access,
    document,
    history,
    tab,
    presence,
    source,
    blocks,
    requestFrame: () => {
      calls.frames++;
    }
  });
  after(animation.dispose);

  return {
    ...fixture,
    ...animation,
    source,
    access,
    history,
    presence,
    tab,
    calls
  };
}

export function createAnimatedModel(
  options: { own?: boolean; } = {}
) {
  const { own = false } = options;
  const source = createSetSource([kWalk]);
  const set = source.document("walk");
  const clipId = "wave";
  set.addClip({ id: clipId, name: "Wave", length: 24000 });
  for (const [tick, x] of [[0, 0], [24000, 2]]) {
    set.writeKey(clipId, "Body/Arm", "position", animationKeyAt(tick, x));
  }

  const fixture = createAnimationFixture(source);
  const { document, animationFocus, addBlock } = fixture;
  const body = addBlock({ name: "Body" }).uuid;
  const limbs = document.addFolder({ name: "Limbs", parentId: body });
  const arm = addBlock({
    name: "Arm",
    parentId: limbs,
    transform: BlockTransform.create({ position: { x: 1, y: 0, z: 0 } })
  }).uuid;
  document.linkAnimationSet(kWalk, { own });
  animationFocus.focusClip("walk", clipId);
  const sets = document.tree.animationSets;
  function readClip(
    id = clipId
  ) {
    const clip = set.set.clip(id);
    assert.ok(clip);

    return clip.toJSON();
  }

  return {
    ...fixture,
    set,
    clipId,
    ids: { body, limbs, arm },
    clipScope: animationScope({ setId: "walk", clipId }, sets),
    setScope: animationScope({ setId: "walk", clipId: null }, sets),
    readClip,
    trackPaths: (id?: string) => readClip(id).tracks.map(({ path }) => path),
    armKeys: (channel: "position" | "rotation" | "scale" = "position") => readClip().tracks
      .find(({ path }) => path === "Body/Arm")?.[channel] ?? [],
    bindings: () => sets.get("walk")?.bindings ?? [],
    armX: () => fixture.blocks.get(arm)?.transform.position.x
  };
}

export function animationKeyAt(
  tick: number,
  x: number,
  interpolation: AnimationKeyJSON["interpolation"] = "linear"
): AnimationKeyJSON {
  return {
    tick,
    value: { x, y: 0, z: 0 },
    interpolation
  };
}

export async function runMenuItem(
  menu: MenuSession,
  label: string
): Promise<void> {
  const item = menu.items.find((entry) => entry !== "separator" && entry.label === label);
  assert.ok(item !== undefined && item !== "separator", `no "${label}" in the menu`);
  await menu.run(item.id, MENU_POINT);
}

export function menuStates(
  menu: MenuSession
): [string, boolean][] {
  return menu.items.flatMap((entry) => (
    entry === "separator" ? [] : [[entry.label, entry.disabled !== true]]
  ));
}
