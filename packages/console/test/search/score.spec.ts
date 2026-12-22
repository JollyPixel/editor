// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  MATCH_TIERS,
  score,
  scoreTypo
} from "#src/search/score.ts";

function highlighted(
  query: string,
  candidate: string
): string {
  let text = "";
  let cursor = 0;
  for (const { start, end } of score(query, candidate)?.ranges ?? []) {
    text += `${candidate.slice(cursor, start)}[${candidate.slice(start, end)}]`;
    cursor = end;
  }

  return text + candidate.slice(cursor);
}

test("score ranks a match by tier and highlights the matched characters", () => {
  const cases: [keyof typeof MATCH_TIERS, string, string][] = [
    ["exact", "brush.size", "[brush.size]"],
    ["exact", "FPS", "[fps]"],
    ["prefix", "brush.s", "[brush.s]ize"],
    ["prefix", "café", "[café].menu"],
    ["wordBoundary", "bs", "[b]rush.[s]ize"],
    ["wordBoundary", "brsi", "[br]ush.[si]ze"],
    ["wordBoundary", "size", "brush.[size]"],
    ["wordBoundary", "gaf", "[g]it.[a]uto[F]etch"],
    ["wordBoundary", "fy", "brush.[f]lip[Y]"],
    ["wordBoundary", "rm", "brush.[r]otation-[m]ode"],
    ["substring", "ush", "br[ush].size"],
    ["substring", "etc", "git.autoF[etc]h"],
    ["subsequence", "bze", "[b]rush.si[ze]"],
    ["subsequence", "hsz", "brus[h].[s]i[z]e"],
    ["subsequence", "l2", "[l]ayer[2]"]
  ];
  for (const [tier, query, expected] of cases) {
    const candidate = expected.replace(/[[\]]/g, "");

    assert.equal(score(query, candidate)?.tier, MATCH_TIERS[tier], query);
    assert.equal(highlighted(query, candidate), expected);
  }

  for (const query of ["xyz", "", "brush.size.extra", "brush.sise"]) {
    assert.equal(score(query, "brush.size"), null, query);
  }
});

test("within a tier, a longer prefix and a tighter subsequence rank higher", () => {
  for (const [query, better, worse] of [["he", "help", "helpers"], ["bze", "bxze", "bxxxxxze"]]) {
    const [high, low] = [score(query, better), score(query, worse)];

    assert.ok(high && low && high.score > low.score, query);
  }
});

test("scoreTypo matches a mistyped word start with no highlight", () => {
  assert.deepEqual(scoreTypo("brush.sise", "brush.size"), {
    tier: MATCH_TIERS.typo,
    score: 0.9,
    ranges: []
  });
  assert.equal(scoreTypo("sise", "brush.size")?.tier, MATCH_TIERS.typo);
  assert.equal(scoreTypo("siz", "brush.rize"), null);
  assert.equal(scoreTypo("camera", "brush.size"), null);
});
