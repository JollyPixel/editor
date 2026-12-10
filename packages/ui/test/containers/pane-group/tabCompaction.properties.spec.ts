// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  naturalTabsWidth,
  tabLabelsFit,
  type TabExtent
} from "../../../src/containers/pane-group/tabCompaction.ts";

// CONSTANTS
const kTab: fc.Arbitrary<TabExtent> = fc
  .record({
    iconWidth: fc.integer({ min: 16, max: 32 }),
    labelContentWidth: fc.integer({ min: 0, max: 200 }),
    shownRatio: fc.double({ min: 0, max: 1, noNaN: true }),
    innerGap: fc.integer({ min: 0, max: 8 }),
    labelHidden: fc.boolean()
  })
  .map(({ iconWidth, labelContentWidth, shownRatio, innerGap, labelHidden }) => {
    const labelWidth = labelHidden ? 0 : Math.floor(labelContentWidth * shownRatio);

    return {
      tabWidth: iconWidth + (labelHidden ? 0 : innerGap + labelWidth),
      labelWidth,
      labelContentWidth,
      labelHidden,
      innerGap
    };
  });
const kGap = fc.integer({ min: 0, max: 8 });

function expanded(
  tab: TabExtent
): TabExtent {
  const tabWidth = tab.tabWidth +
    (tab.labelHidden ? tab.innerGap : 0) +
    (tab.labelContentWidth - (tab.labelHidden ? 0 : tab.labelWidth));

  return {
    ...tab,
    tabWidth,
    labelWidth: tab.labelContentWidth,
    labelHidden: false
  };
}

describe("tab compaction properties", () => {
  test("the natural width is the same whether labels are shown, cut or hidden", () => {
    fc.assert(
      fc.property(fc.array(kTab, { maxLength: 8 }), kGap, (tabs, gap) => {
        assert.strictEqual(naturalTabsWidth(tabs, gap), naturalTabsWidth(tabs.map(expanded), gap));
      })
    );
  });

  test("the natural width is never below the rendered width", () => {
    fc.assert(
      fc.property(fc.array(kTab, { maxLength: 8 }), kGap, (tabs, gap) => {
        const rendered = tabs.reduce((total, tab) => total + tab.tabWidth, 0) +
          (gap * Math.max(tabs.length - 1, 0));

        assert.ok(naturalTabsWidth(tabs, gap) >= rendered);
      })
    );
  });

  test("labels fit any width at or above the natural width, and no width half a pixel below", () => {
    fc.assert(
      fc.property(fc.array(kTab, { maxLength: 8 }), kGap, fc.nat({ max: 400 }), (tabs, gap, extra) => {
        const natural = naturalTabsWidth(tabs, gap);

        assert.ok(tabLabelsFit(natural, natural + extra));
        assert.ok(!tabLabelsFit(natural, natural - 0.51 - extra));
      })
    );
  });
});
