// Import Third-party Dependencies
import { expect } from "@playwright/test";
import { Scenario } from "@jolly-pixel/e2e/scenario";

// Import Internal Dependencies
import {
  TerrainArchive,
  type LandmarkRow,
  type TerrainExpectation
} from "./support/TerrainArchive.ts";
import { TerrainPage } from "./support/TerrainPage.ts";

// CONSTANTS
const kCamera = {
  position: { x: 64, y: 105, z: 185 },
  pitch: -0.72
};
const kMesaHeight = 16;
const kMesaRadius = 34;
const kHillStep = 5;
const kFoot = { x: 64, z: 112 };
const kLip = { x: 64, z: 56 };
const kLandmarks = {
  summit: { x: 64, z: 44 },
  ramp: { x: 64, z: 84 },
  hill: { x: 104, z: 100 },
  cave: { x: 24, z: 100 }
};

const kFlat: LandmarkRow = {
  height: 0,
  material: "Ground",
  hole: false
};
const kGround = {
  name: "Ground",
  albedo: null
};
const kExtended: TerrainExpectation = {
  chunks: {
    "0,0": 1,
    "1,0": 1,
    "1,1": 1,
    "0,1": 1
  },
  landmarks: {
    summit: kFlat,
    ramp: kFlat,
    hill: kFlat,
    cave: kFlat
  },
  materials: [kGround],
  pointsOfInterest: []
};
const kMesa: TerrainExpectation = {
  ...kExtended,
  landmarks: {
    ...kExtended.landmarks,
    summit: { ...kFlat, height: kMesaHeight }
  }
};
const kRamped: TerrainExpectation = {
  ...kMesa,
  landmarks: {
    ...kMesa.landmarks,
    ramp: { ...kFlat, height: kMesaHeight / 2 }
  }
};
const kTerraced: TerrainExpectation = {
  ...kRamped,
  chunks: {
    ...kRamped.chunks,
    "1,1": 4
  },
  landmarks: {
    ...kRamped.landmarks,
    hill: { ...kFlat, height: kHillStep * 2 }
  }
};
const kPainted: TerrainExpectation = {
  ...kTerraced,
  landmarks: {
    summit: { ...kTerraced.landmarks.summit, material: "Rock" },
    ramp: { ...kTerraced.landmarks.ramp, material: "Grass" },
    hill: { ...kTerraced.landmarks.hill, material: "Grass" },
    cave: { ...kTerraced.landmarks.cave, material: "Grass" }
  },
  materials: [
    kGround,
    { name: "Grass", albedo: "texture" },
    { name: "Rock", albedo: "texture" }
  ]
};
const kCut: TerrainExpectation = {
  ...kPainted,
  landmarks: {
    ...kPainted.landmarks,
    cave: { ...kPainted.landmarks.cave, hole: true }
  }
};
const kMarked: TerrainExpectation = {
  ...kCut,
  pointsOfInterest: [
    { name: "Mesa", chunks: ["0,0"] }
  ]
};

new Scenario<TerrainPage, TerrainExpectation>({
  id: "shape-mesa",
  title: "shape a mesa with a ramp, a terraced hill and a pit from one flat chunk",
  open: async(page) => {
    const terrain = new TerrainPage(page);
    await terrain.openOffline();

    return terrain;
  },
  ready: (terrain) => terrain.viewport.pinCamera(kCamera),
  describe: (archive) => new TerrainArchive(archive).describe(kLandmarks),
  chapters: [
    {
      id: "extend",
      title: "grow the ground to four chunks, taking back one added by mistake",
      play: async(terrain) => {
        await terrain.useTool("chunks");
        await terrain.click({ x: 96, z: 32 });
        await terrain.click({ x: 96, z: 96 });
        await terrain.click({ x: 32, z: 96 });

        await terrain.click({ x: -12, z: 32 });
        await expect.poll(() => terrain.chunkCount()).toBe(5);
        await terrain.click({ x: -12, z: 32 }, "Control");
        await expect.poll(() => terrain.chunkCount()).toBe(4);
        await terrain.undo();
        await expect.poll(() => terrain.chunkCount()).toBe(5);
        await terrain.undo();
        await expect.poll(() => terrain.chunkCount()).toBe(4);
      },
      expected: kExtended
    },
    {
      id: "mesa",
      title: "flatten a plateau at a fixed height across the chunk edge",
      play: async(terrain) => {
        await terrain.useTool("flatten");
        await terrain.slide("size", kMesaRadius);
        await terrain.slide("strength", 100);
        await terrain.tool("flatten-target").click();
        await terrain.enter("flatten-height", kMesaHeight);

        await terrain.hold(
          kLandmarks.summit,
          () => terrain.expectHeight(kLip, kMesaHeight),
          kMesaHeight
        );
      },
      expected: kMesa
    },
    {
      id: "ramp",
      title: "drag a ramp up to the plateau, undone and redone from the keyboard",
      play: async(terrain) => {
        await terrain.useTool("ramp");
        await terrain.slide("size", 10);
        await terrain.slide("strength", 100);
        await terrain.drag(kFoot, kLip);
        await terrain.expectHeight(kLandmarks.ramp, kMesaHeight / 2);

        await terrain.shortcut("Control+z");
        await terrain.expectHeight(kLandmarks.ramp, 0);
        await terrain.shortcut("Control+y");
      },
      expected: kRamped
    },
    {
      id: "terrace",
      title: "raise a hill, refine its chunk and step the hill into terraces",
      play: async(terrain) => {
        await terrain.useTool("raise");
        await terrain.slide("size", 22);
        await terrain.slide("strength", 50);
        await terrain.hold(
          kLandmarks.hill,
          () => expect.poll(
            () => terrain.heightAt(kLandmarks.hill),
            { intervals: [50], timeout: 10_000 }
          ).toBeGreaterThan(kHillStep * 1.8),
          kHillStep * 2
        );

        await terrain.useTool("chunks");
        await terrain.useChunkMode("detail");
        await terrain.useChunkTier(4);
        await terrain.click(kLandmarks.hill);

        await terrain.useTool("terrace");
        await terrain.slide("strength", 100);
        await terrain.enter("terrace-step", kHillStep);
        await terrain.slide("terrace-sharpness", 100);
        await terrain.hold(
          kLandmarks.hill,
          () => terrain.expectHeight(kLandmarks.hill, kHillStep * 2)
        );
      },
      expected: kTerraced
    },
    {
      id: "paint",
      title: "drop two textures, grow grass everywhere and lay rock on the mesa",
      play: async(terrain) => {
        const { materials } = terrain;
        await materials.dropImage("meadow.png", "#4c8f2f");
        await materials.rename("Meadow", "Grass");
        await materials.dropImage("rock.png", "#b04a30");
        await expect(materials.swatch("Rock")).toHaveAttribute("aria-selected", "true");

        await terrain.useTool("paint");
        await terrain.slide("strength", 100);
        await terrain.slide("size", 128);
        await materials.select("Grass");
        await terrain.hold(
          kLandmarks.ramp,
          () => expect.poll(() => terrain.tint(kLandmarks.cave)).toBe("green")
        );

        await terrain.slide("size", 30);
        await materials.select("Rock");
        await terrain.hold(
          kLandmarks.summit,
          () => expect.poll(() => terrain.tint(kLandmarks.summit)).toBe("red")
        );

        await materials.replaceImage("rock.png", "#4a62a8");
        await expect.poll(() => terrain.tint(kLandmarks.summit)).toBe("blue");
        expect(await terrain.tint(kLandmarks.hill)).toBe("green");
      },
      expected: kPainted
    },
    {
      id: "pit",
      title: "cut a pit that opens onto the background",
      play: async(terrain) => {
        await terrain.useTool("holes");
        await terrain.slide("size", 8);
        await terrain.click(kLandmarks.cave);
        await terrain.useTool("raise");
        await expect.poll(() => terrain.tint(kLandmarks.cave)).toBe("neutral");
      },
      expected: kCut
    },
    {
      id: "landmark",
      title: "mark the mesa as a point of interest without sculpting it",
      play: async(terrain) => {
        const { pointsOfInterest } = terrain;
        await pointsOfInterest.add("Mesa");
        await pointsOfInterest.toggleChunkEditing();
        await terrain.click({ x: 48, z: 44 });
        await expect(pointsOfInterest.row("Mesa")).toContainText("1 chunk");
        await pointsOfInterest.toggleChunkEditing();
      },
      expected: kMarked
    },
    {
      id: "heightmap",
      title: "import the exported heightmap twice as high, then undo it in one step",
      play: async(terrain) => {
        const files = await terrain.exchange.exportHeightmap();
        await terrain.exchange.importHeightmap(files, kMesaHeight * 2);
        await terrain.expectHeight(kLandmarks.summit, kMesaHeight * 2);
        await terrain.undo();
        await terrain.expectHeight(kLandmarks.summit, kMesaHeight);
      },
      expected: kMarked
    },
    {
      id: "reload",
      title: "the landscape survives a page reload",
      play: async(terrain) => {
        await terrain.reload();
        await terrain.viewport.pinCamera(kCamera);
        await expect.poll(() => terrain.tint(kLandmarks.summit)).toBe("blue");
        expect(await terrain.tint(kLandmarks.hill)).toBe("green");
        expect(await terrain.tint(kLandmarks.cave)).toBe("neutral");
      },
      expected: kMarked
    },
    {
      id: "round-trip",
      title: "export, wipe the offline data and import the landscape back",
      play: async(terrain) => {
        const download = await terrain.archives.exportArchive();
        const archivePath = await download.path();

        await terrain.archives.resetOfflineData();
        await terrain.archives.importArchive(archivePath);
        await terrain.viewport.pinCamera(kCamera);
        await expect.poll(() => terrain.tint(kLandmarks.summit)).toBe("blue");
      },
      expected: kMarked
    }
  ]
}).register();
