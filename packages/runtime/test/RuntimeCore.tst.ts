// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import * as CorePackage from "../src/index.ts";

interface SpriteScene {
  sprites: string[];
}

declare const canvas: HTMLCanvasElement;
declare const backend: CorePackage.RuntimeBackend<
  CorePackage.RuntimeWorld,
  SpriteScene
>;

test("RuntimeCore loads the scene type of its backend", () => {
  const runtime = new CorePackage.RuntimeCore(canvas, backend);

  expect(runtime.load).type.toBeCallableWith({
    scene: { sprites: [] }
  });
  expect(runtime.load).type.not.toBeCallableWith({
    scene: { name: "level" }
  });
});

test("RuntimeCore takes its render cap from frameRate only", () => {
  expect(CorePackage.RuntimeCore).type.toBeConstructableWith(canvas, backend, {
    frameRate: CorePackage.FrameRate.capped(30),
    loop: { fixedFps: 30 }
  });
  expect(CorePackage.RuntimeCore).type.not.toBeConstructableWith(canvas, backend, {
    loop: { maxFps: 30 }
  });

  const runtime = new CorePackage.RuntimeCore(canvas, backend);
  expect(runtime.load).type.not.toBeCallableWith({ maxFps: 30 });
});
