// Import Third-party Dependencies
import {
  ANIMATION_CHANNELS,
  ClipSampler,
  FrameRate,
  roundKeyValue,
  type AnimationSample
} from "@jolly-pixel/asset.voxel-animation/client";
import {
  BlockTransform,
  TrackBinding,
  type BlockTransformJSON,
  type ModelDocument
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import type { AnimationPoser } from "../session/AnimationPoser.ts";
import type { AnimationSession } from "../session/AnimationSession.ts";
import type { ScopeRecorder } from "../../history/index.ts";
import type { ModelBlock } from "../../../scene/index.ts";
import type { ClipKey } from "../../../state/index.ts";
import type {
  TransformMode,
  TransformTarget
} from "../../transform/index.ts";
import type { AnimationLibrary } from "../library/AnimationLibrary.ts";

// CONSTANTS
const kAnimatedModes: readonly TransformMode[] = ["pos", "angle", "scale"];
const kRestSample: Required<AnimationSample> = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 }
};

export interface AnimationKeyerOptions {
  document: ModelDocument;
  history: ScopeRecorder<ClipKey>;
  blocks: {
    get(id: string): PosedBlock | undefined;
  };
  session: Pick<AnimationSession, "focused" | "playback" | "active">;
  poser: Pick<AnimationPoser, "reset">;
  animations: Pick<AnimationLibrary, "editableSet">;
}

type PosedBlock = Pick<ModelBlock, "uuid" | "transform">;

type KeyedChannels = "changed" | "all";

export class AnimationKeyer implements TransformTarget {
  readonly modes = kAnimatedModes;
  readonly snapField = "snapAnimate";
  readonly locks = (): boolean => false;

  #options: AnimationKeyerOptions;

  constructor(
    options: AnimationKeyerOptions
  ) {
    this.#options = options;
  }

  get writable(): boolean {
    const focused = this.#options.session.focused;

    return focused !== null && this.#options.animations.editableSet(focused.set.id);
  }

  get canKey(): boolean {
    const { session } = this.#options;

    return session.active && session.focused !== null && this.writable;
  }

  end(
    block: PosedBlock
  ): void {
    this.commit(block);
  }

  commit(
    block: PosedBlock
  ): void {
    if (!this.#key(block.uuid, block.transform, "changed")) {
      this.#options.poser.reset(block.uuid);
    }
  }

  keyBlock(
    blockId: string
  ): boolean {
    const block = this.#options.blocks.get(blockId);

    return this.canKey &&
      block !== undefined &&
      this.#key(blockId, block.transform, "all");
  }

  #key(
    blockId: string,
    pose: BlockTransformJSON,
    channels: KeyedChannels
  ): boolean {
    const { document: { tree }, session } = this.#options;
    const { focused } = session;
    const rest = tree.nodes.block(blockId)?.transform;
    if (focused === null || rest === undefined || !this.writable) {
      return false;
    }

    const { key, set, link, clip } = focused;
    const path = new TrackBinding(clip.tracks.map((track) => track.path), link, tree).trackPath(blockId);
    const { tick } = session.playback;
    const shown = { ...kRestSample, ...new ClipSampler(clip).sample(tick).get(path) };
    const delta = new BlockTransform(rest).deltaTo(pose);
    const frameTick = Math.min(new FrameRate(clip.fps).snap(tick), clip.length);

    return this.#options.history.record(key, `Key ${tree.nodes.get(blockId)?.name ?? ""}`, () => {
      let keyed = false;
      for (const channel of ANIMATION_CHANNELS) {
        const value = roundKeyValue(delta[channel]);
        const was = roundKeyValue(shown[channel]);
        const unchanged = value.x === was.x && value.y === was.y && value.z === was.z;
        if (channels === "all" || !unchanged) {
          const current = set.document.set.clip(clip.id)?.keyAt(path, channel, frameTick);
          const key = {
            tick: frameTick,
            value,
            interpolation: current?.interpolation ?? "linear"
          };
          keyed = set.document.writeKey(clip.id, path, channel, key) || keyed;
        }
      }

      return keyed;
    });
  }
}
