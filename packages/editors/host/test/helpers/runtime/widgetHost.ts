export interface FakeWidget {
  hidden: boolean;
}

export interface FakeWidgetHost {
  viewHelper: FakeWidget | null;
  metrics: {
    hud: FakeWidget | null;
  };
  profiler: FakeWidget;
}

export function createWidgetHost(
  overrides: Partial<FakeWidgetHost> = {}
): FakeWidgetHost {
  return {
    viewHelper: {
      hidden: false
    },
    metrics: {
      hud: {
        hidden: false
      }
    },
    profiler: {
      hidden: true
    },
    ...overrides
  };
}
