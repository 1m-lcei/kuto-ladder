import { expect, test } from "bun:test";

import { generateBoundaries } from "../../scripts/precompute";
import boundaries from "../../src/generated/rank-boundaries.json";
import { calculatePath } from "../../src/rank";
import { getNextRankRange } from "../../src/rank-rules";
import {
  calculatePath as referencePath,
  getNextRankRange as referenceRange,
} from "../reference/rankCalculator";
import { referenceData } from "../reference/rankData";

const data = referenceData();
const strategies = ["efficient", "target-second", "match-heavy"] as const;
for (const strategy of strategies) {
  test(`${strategy}: all 15,000 ranks match 8e4ad79`, () => {
    for (let rank = 2; rank <= 15001; rank++) {
      expect(calculatePath(rank, strategy)).toEqual(
        referencePath(rank, strategy, data[strategy]),
      );
    }
  }, 30000);
}

test("generated data is reproducible and every boundary encodes the old cost", async () => {
  const committed = await Bun.file(
    new URL("../../src/generated/rank-boundaries.json", import.meta.url),
  ).text();
  expect(committed).toBe(JSON.stringify(generateBoundaries()));
  for (const strategy of strategies) {
    for (const [cost, rank] of boundaries[strategy].entries()) {
      expect(data[strategy][rank]).toBe(cost);
      if (cost > 0) expect(data[strategy][rank - 1]).toBe(cost - 1);
      expect(data[strategy][rank + 1]).toBeGreaterThanOrEqual(cost);
    }
  }
});

test("every next-rank range matches the original [max, min] rules", () => {
  for (let rank = 1; rank <= 15001; rank++) {
    expect(getNextRankRange(rank)).toEqual(referenceRange(rank));
  }
});

test("the longest path has 138 matches", () => {
  expect(calculatePath(15001, "match-heavy")).toHaveLength(138);
});

test("reaching the target or entering an invalid rank needs no path", () => {
  expect(calculatePath(2, "target-second")).toEqual([]);
  for (const rank of [0, 1, 15002, 2.5, NaN, Infinity]) {
    for (const strategy of strategies)
      expect(calculatePath(rank, strategy)).toEqual([]);
  }
});
