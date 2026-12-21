// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  type GridPlane,
  GridPlaneValue
} from "./GridPlaneValue.ts";
import {
  createGridUniforms,
  buildGridColorNode,
  buildGridMaterial,
  type GridColorNodeOptions,
  type GridFeatures,
  type GridStyle,
  type GridFadeFrom,
  type GridUniforms
} from "./shader.ts";
import {
  GridColor
} from "./GridColor.ts";
import {
  GridStyleValue
} from "./GridStyleValue.ts";
import {
  GridFadeValue
} from "./GridFadeValue.ts";

// CONSTANTS
const kInfiniteGridQuadSize = 2;

const kNumberUniformKeys = [
  "cellSize",
  "sectionSize",
  "cellThickness",
  "sectionThickness",
  "crossSize",
  "hideCellOnSectionFadeWidth",
  "fadeDistance",
  "fadeStrength",
  "axisThickness",
  "offset"
] as const;

const kFeatureKeys = [
  "hideCellOnSection",
  "showSection",
  "showAxes"
] as const satisfies ReadonlyArray<keyof GridFeatures>;

export interface GridCellOptions {
  /**
   * Cell style.
   * @default "lines"
   */
  style?: GridStyle;
  /**
   * Cell spacing in world units.
   * @default 1
   */
  size?: number;
  /**
   * Cell color.
   * @default "#393939"
   */
  color?: THREE.ColorRepresentation;
  /**
   * Line width, in pixels.
   * @default 1
   */
  thickness?: number;
}

export interface GridSectionOptions {
  /**
   * Show the section grid.
   * @default true
   */
  show?: boolean;
  /**
   * Section style.
   * @default "lines"
   */
  style?: GridStyle;
  /**
   * Cells per section.
   * @default 10
   */
  size?: number;
  /**
   * Section color.
   * @default "#787878"
   */
  color?: THREE.ColorRepresentation;
  /**
   * Line width, in pixels.
   * @default 2
   */
  thickness?: number;
}

export interface GridFadeOptions {
  /**
   * Distance-fade anchor.
   * @default "camera"
   */
  from?: GridFadeFrom;
  /**
   * Object used by `"target"` fade mode.
   * Required when `from` is `"target"`; its world position is read every frame.
   */
  target?: THREE.Object3D;
  /**
   * Fade distance in world units.
   * @default 100
   */
  distance?: number;
  /**
   * Fade curve exponent.
   * @default 1
   */
  strength?: number;
}

export interface GridAxesOptions {
  /**
   * Show the two axes contained by the grid plane.
   * @default true
   */
  show?: boolean;
  /**
   * Axis width, in pixels.
   * @default 2
   */
  thickness?: number;
  /**
   * X-axis color.
   * @default "#e54b4b"
   */
  xColor?: THREE.ColorRepresentation;
  /**
   * Y-axis color.
   * @default "#4bc94b"
   */
  yColor?: THREE.ColorRepresentation;
  /**
   * Z-axis color.
   * @default "#4b7bc9"
   */
  zColor?: THREE.ColorRepresentation;
}

export interface GridOptions {
  /**
   * Grid plane.
   * @default "xz"
   */
  plane?: GridPlane;
  /**
   * Finite quad edge length. Ignored by infinite grids.
   * @default Math.max(fadeDistance * 4, 200)
   */
  extent?: number;
  /**
   * Fine grid settings.
   */
  cell?: GridCellOptions;
  /**
   * Section grid settings.
   */
  section?: GridSectionOptions;
  /**
   * Cross half-length as a fraction of a cell.
   * @default 0.2
   */
  crossSize?: number;
  /**
   * Suppress fine lines where section lines are drawn.
   * @default false
   */
  hideCellOnSection?: boolean;
  /**
   * Fine-line suppression width in cells. Used by the `"lines"` style.
   * @default 0.5
   */
  hideCellOnSectionFadeWidth?: number;
  /**
   * Fade settings.
   */
  fade?: GridFadeOptions;
  /**
   * Axis settings.
   */
  axes?: GridAxesOptions;
  /**
   * Offset along the plane normal.
   * @default 0
   */
  offset?: number;
  /**
   * Visible state.
   * @default true
   */
  enabled?: boolean;
  /**
   * Recenter each frame under the camera or `fade.target`.
   * Ignored by infinite grids.
   * @default fade.from !== "origin"
   */
  followCamera?: boolean;
  /**
   * Render a boundless plane.
   * @default false
   */
  infiniteGrid?: boolean;
  /**
   * Draw the plane from below as well as from above.
   * @default false
   */
  doubleSided?: boolean;
}

export interface GridCellDefaults {
  style: GridStyleValue;
  size: number;
  color: THREE.ColorRepresentation;
  thickness: number;
}

export interface GridSectionDefaults {
  show: boolean;
  style: GridStyleValue;
  size: number;
  color: THREE.ColorRepresentation;
  thickness: number;
}

export interface GridFadeDefaults {
  from: GridFadeFrom;
  distance: number;
  strength: number;
}

export interface GridAxesDefaults {
  show: boolean;
  thickness: number;
  xColor: THREE.ColorRepresentation;
  yColor: THREE.ColorRepresentation;
  zColor: THREE.ColorRepresentation;
}

export interface GridExtentDefaults {
  /**
   * Floor applied to `fadeDistance * fadeMultiplier`.
   */
  minimum: number;
  /**
   * Multiplier applied to `fade.distance` when `GridOptions.extent` is omitted.
   */
  fadeMultiplier: number;
}

export interface GridDefaults {
  plane: GridPlaneValue;
  cell: GridCellDefaults;
  section: GridSectionDefaults;
  crossSize: number;
  hideCellOnSection: boolean;
  hideCellOnSectionFadeWidth: number;
  fade: GridFadeDefaults;
  axes: GridAxesDefaults;
  offset: number;
  enabled: boolean;
  infiniteGrid: boolean;
  doubleSided: boolean;
  extent: GridExtentDefaults;
}

export interface Grid {
  cellSize: number;
  sectionSize: number;
  cellThickness: number;
  sectionThickness: number;
  crossSize: number;
  hideCellOnSectionFadeWidth: number;
  fadeDistance: number;
  fadeStrength: number;
  axisThickness: number;
  offset: number;
  hideCellOnSection: boolean;
  showSection: boolean;
  showAxes: boolean;
}

export class Grid extends THREE.Mesh<THREE.PlaneGeometry> {
  static readonly Defaults: GridDefaults = {
    plane: new GridPlaneValue("xz"),
    cell: {
      style: new GridStyleValue("lines", "cellStyle"),
      size: 1,
      color: "#393939",
      thickness: 1
    },
    section: {
      show: true,
      style: new GridStyleValue("lines", "sectionStyle"),
      size: 10,
      color: "#787878",
      thickness: 2
    },
    crossSize: 0.2,
    hideCellOnSection: false,
    hideCellOnSectionFadeWidth: 0.5,
    fade: {
      from: "camera",
      distance: 100,
      strength: 1
    },
    axes: {
      show: true,
      thickness: 2,
      xColor: "#e54b4b",
      yColor: "#4bc94b",
      zColor: "#4b7bc9"
    },
    offset: 0,
    enabled: true,
    infiniteGrid: false,
    doubleSided: false,
    extent: {
      minimum: 200,
      fadeMultiplier: 4
    }
  };

  readonly plane: GridPlaneValue;
  readonly cellStyle: GridStyleValue;
  readonly sectionStyle: GridStyleValue;
  readonly cellColor: GridColor;
  readonly sectionColor: GridColor;
  readonly xAxisColor: GridColor;
  readonly yAxisColor: GridColor;
  readonly zAxisColor: GridColor;
  readonly fade: GridFadeValue;
  readonly infiniteGrid: boolean;
  readonly doubleSided: boolean;
  followCamera: boolean;

  readonly #uniforms: GridUniforms;
  #extent: number;

  constructor(
    options: GridOptions = {}
  ) {
    const cell = options.cell ?? {};
    const section = options.section ?? {};
    const axes = options.axes ?? {};
    const fadeOptions = options.fade ?? {};

    const defaults = Grid.Defaults;

    const plane = options.plane === undefined ?
      defaults.plane.clone() :
      new GridPlaneValue(options.plane);
    const cellStyle = cell.style === undefined ?
      defaults.cell.style.clone() :
      new GridStyleValue(cell.style, "cellStyle");
    const sectionStyle = section.style === undefined ?
      defaults.section.style.clone() :
      new GridStyleValue(section.style, "sectionStyle");

    const infiniteGrid = options.infiniteGrid ?? defaults.infiniteGrid;
    const doubleSided = options.doubleSided ?? defaults.doubleSided;

    const fadeDistance = fadeOptions.distance ?? defaults.fade.distance;
    const extent = options.extent ?? Math.max(
      fadeDistance * defaults.extent.fadeMultiplier,
      defaults.extent.minimum
    );

    const geometry = infiniteGrid ?
      new THREE.PlaneGeometry(kInfiniteGridQuadSize, kInfiniteGridQuadSize) :
      createExtentGeometry(plane, extent);

    const uniforms = createGridUniforms({
      cellSize: cell.size ?? defaults.cell.size,
      sectionSize: section.size ?? defaults.section.size,
      cellColor: cell.color ?? defaults.cell.color,
      sectionColor: section.color ?? defaults.section.color,
      cellThickness: cell.thickness ?? defaults.cell.thickness,
      sectionThickness: section.thickness ?? defaults.section.thickness,
      crossSize: options.crossSize ?? defaults.crossSize,
      hideCellOnSectionFadeWidth: options.hideCellOnSectionFadeWidth ?? defaults.hideCellOnSectionFadeWidth,
      fadeDistance,
      fadeStrength: fadeOptions.strength ?? defaults.fade.strength,
      axisThickness: axes.thickness ?? defaults.axes.thickness,
      xAxisColor: axes.xColor ?? defaults.axes.xColor,
      yAxisColor: axes.yColor ?? defaults.axes.yColor,
      zAxisColor: axes.zColor ?? defaults.axes.zColor,
      offset: options.offset ?? defaults.offset
    });
    const fade = new GridFadeValue(
      fadeOptions.from ?? defaults.fade.from,
      fadeOptions.target
    );
    const features: GridFeatures = {
      hideCellOnSection: options.hideCellOnSection ?? defaults.hideCellOnSection,
      showSection: section.show ?? defaults.section.show,
      showAxes: axes.show ?? defaults.axes.show
    };
    const colorNodeOptions: GridColorNodeOptions = {
      plane: plane.value,
      cellStyle: cellStyle.value,
      sectionStyle: sectionStyle.value,
      uniforms,
      fadeFrom: fade.from,
      infiniteGrid,
      features
    };
    const material = buildGridMaterial({
      ...colorNodeOptions,
      doubleSided
    });

    super(geometry, material);

    this.plane = plane;
    this.cellStyle = cellStyle;
    this.sectionStyle = sectionStyle;
    this.cellColor = new GridColor(uniforms.cellColor.value);
    this.sectionColor = new GridColor(uniforms.sectionColor.value);
    this.xAxisColor = new GridColor(uniforms.xAxisColor.value);
    this.yAxisColor = new GridColor(uniforms.yAxisColor.value);
    this.zAxisColor = new GridColor(uniforms.zAxisColor.value);
    this.fade = fade;
    this.infiniteGrid = infiniteGrid;
    this.doubleSided = doubleSided;
    this.#extent = extent;
    this.followCamera = options.followCamera ?? (fade.from !== "origin");
    this.frustumCulled = false;
    this.visible = options.enabled ?? defaults.enabled;
    this.#uniforms = uniforms;

    for (const key of kNumberUniformKeys) {
      Object.defineProperty(this, key, {
        get: () => uniforms[key].value,
        set: (value: number) => {
          uniforms[key].value = value;
        },
        enumerable: true
      });
    }

    for (const key of kFeatureKeys) {
      Object.defineProperty(this, key, {
        get: () => features[key],
        set: (value: boolean) => {
          if (value === features[key]) {
            return;
          }
          features[key] = value;
          material.colorNode = buildGridColorNode(colorNodeOptions);
          material.needsUpdate = true;
        },
        enumerable: true
      });
    }

    this.onBeforeRender = this.#onBeforeRender;
  }

  readonly #onBeforeRender = (
    _renderer: unknown,
    _scene: unknown,
    camera: THREE.Camera
  ): void => {
    this.fade.trackTarget(
      this.#uniforms.targetPosition.value,
      camera.position
    );

    if (this.infiniteGrid) {
      return;
    }

    const source = this.followCamera ?
      this.fade.anchorPosition(
        camera.position,
        this.#uniforms.targetPosition.value
      ) :
      {
        x: 0,
        y: 0,
        z: 0
      };
    const next = this.plane.followPosition(
      source,
      this.#uniforms.offset.value
    );

    this.position.set(
      next.x,
      next.y,
      next.z
    );
  };

  get extent(): number {
    return this.#extent;
  }

  set extent(
    extent: number
  ) {
    if (extent === this.#extent) {
      return;
    }

    this.#extent = extent;
    if (!this.infiniteGrid) {
      this.geometry.dispose();
      this.geometry = createExtentGeometry(this.plane, extent);
    }
  }

  get enabled(): boolean {
    return this.visible;
  }

  set enabled(
    value: boolean
  ) {
    this.visible = value;
  }

  toOptions(): GridOptions {
    return {
      plane: this.plane.value,
      extent: this.extent,
      cell: {
        style: this.cellStyle.value,
        size: this.cellSize,
        color: this.cellColor.value,
        thickness: this.cellThickness
      },
      section: {
        show: this.showSection,
        style: this.sectionStyle.value,
        size: this.sectionSize,
        color: this.sectionColor.value,
        thickness: this.sectionThickness
      },
      crossSize: this.crossSize,
      hideCellOnSection: this.hideCellOnSection,
      hideCellOnSectionFadeWidth: this.hideCellOnSectionFadeWidth,
      fade: {
        from: this.fade.from,
        target: this.fade.target ?? undefined,
        distance: this.fadeDistance,
        strength: this.fadeStrength
      },
      axes: {
        show: this.showAxes,
        thickness: this.axisThickness,
        xColor: this.xAxisColor.value,
        yColor: this.yAxisColor.value,
        zColor: this.zAxisColor.value
      },
      offset: this.offset,
      enabled: this.enabled,
      followCamera: this.followCamera,
      infiniteGrid: this.infiniteGrid,
      doubleSided: this.doubleSided
    };
  }

  cloneWith(
    overrides: GridOptions = {}
  ): Grid {
    const options = this.toOptions();

    return new Grid({
      ...options,
      ...overrides,
      cell: {
        ...options.cell,
        ...overrides.cell
      },
      section: {
        ...options.section,
        ...overrides.section
      },
      fade: {
        ...options.fade,
        ...overrides.fade
      },
      axes: {
        ...options.axes,
        ...overrides.axes
      }
    });
  }

  override dispose(): void {
    this.geometry.dispose();

    const materials = Array.isArray(
      this.material
    ) ? this.material : [this.material];
    for (const material of materials) {
      material.dispose();
    }
  }
}

function createExtentGeometry(
  plane: GridPlaneValue,
  extent: number
): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(extent, extent);
  plane.orientGeometry(geometry);

  return geometry;
}

export type {
  GridPlane
} from "./GridPlaneValue.ts";
export type {
  GridStyle,
  GridFadeFrom
} from "./shader.ts";

export {
  GridColor,
  GridPlaneValue,
  GridStyleValue,
  GridFadeValue
};
