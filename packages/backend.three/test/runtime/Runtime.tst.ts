// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import * as RuntimePackage from "../../src/index.ts";

interface TestContext {
  difficulty: "normal" | "hard";
}

type Options = RuntimePackage.RuntimeOptions<TestContext>;

declare const runtime: RuntimePackage.Runtime<TestContext>;
declare const options: RuntimePackage.RuntimeLoadOptions<TestContext>;

test("Runtime.load keeps the runtime context", () => {
  expect(runtime.load).type.toBeCallableWith(options);
});

test("internal runtime helpers are absent from the package API", () => {
  expect<
    Extract<
      keyof typeof RuntimePackage,
      | "loadRuntime"
      | "resolveElement"
      | "resolveOverlayAnchor"
      | "mountFocusHint"
      | "mountViewHelper"
      | "Profiler"
    >
  >().type.toBe<never>();
});

test("Runtime.create accepts a canvas or a selector", () => {
  expect<HTMLCanvasElement | string>().type.toBeAssignableTo<RuntimePackage.RuntimeCanvasTarget>();
  expect<HTMLDivElement>().type.not.toBeAssignableTo<RuntimePackage.RuntimeCanvasTarget>();
});

test("Runtime options accept every form of the overlay features", () => {
  expect<{
    focusHint: true;
    overlay: { container: HTMLElement; };
    viewHelper: true;
    includePerformanceStats: { profiler: true; };
  }>().type.toBeAssignableTo<Options>();
  expect<{
    focusHint: { position: "top-center"; inset: number; text: string; };
    overlay: { container: string; };
    viewHelper: { position: "bottom-right"; inset: number; };
    includePerformanceStats: {
      position: "bottom-center";
      inset: number;
      profiler: { target: HTMLElement; toggleKey: string; };
    };
  }>().type.toBeAssignableTo<Options>();
  expect<{ focusHint: { position: "top"; }; }>().type.not.toBeAssignableTo<Options>();
  expect<{ overlay: { container: number; }; }>().type.not.toBeAssignableTo<Options>();
  expect<{ viewHelper: { position: "top-center"; }; }>().type.not.toBeAssignableTo<Options>();
});

test("Runtime options forward the renderer options", () => {
  expect<{
    webgpu: { antialias: false; };
    output: { pixelRatio: number; };
  }>().type.toBeAssignableTo<Options["renderer"]>();
  expect<{ output: { pixelRatio: string; }; }>().type.not.toBeAssignableTo<Options["renderer"]>();
});

test("every metric goes through runtime.stats", () => {
  expect(runtime.stats.addSource).type.toBeCallableWith({
    metrics: [{ id: "chunks", label: "chunks", unit: "count", sample: () => 1 }]
  });
  expect(runtime.stats.addSource).type.not.toBeCallableWith({
    metrics: [{ label: "chunks" }]
  });
});

test("runtime.overlay mounts content with placement options", () => {
  expect(runtime.overlay.mount).type.toBeCallableWith(
    document.createElement("div"),
    { position: "center", inset: 4, interactive: true }
  );
});
