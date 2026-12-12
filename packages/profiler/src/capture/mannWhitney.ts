export function mannWhitneyPValue(
  left: readonly number[],
  right: readonly number[]
): number {
  const leftCount = left.length;
  const rightCount = right.length;
  const total = leftCount + rightCount;
  const ranked = [
    ...left.map((value) => {
      return { value, left: true };
    }),
    ...right.map((value) => {
      return { value, left: false };
    })
  ].toSorted((a, b) => a.value - b.value);

  let leftRankSum = 0;
  let tieTerm = 0;
  for (let start = 0; start < total;) {
    let end = start + 1;
    while (end < total && ranked[end].value === ranked[start].value) {
      end++;
    }

    const ties = end - start;
    const rank = (start + end + 1) / 2;
    for (let index = start; index < end; index++) {
      if (ranked[index].left) {
        leftRankSum += rank;
      }
    }
    tieTerm += (ties ** 3) - ties;
    start = end;
  }

  const u = leftRankSum - ((leftCount * (leftCount + 1)) / 2);
  const mean = (leftCount * rightCount) / 2;
  const variance = ((leftCount * rightCount) / 12) *
    ((total + 1) - (tieTerm / (total * (total - 1))));
  if (variance <= 0) {
    return 1;
  }

  const z = Math.max(0, Math.abs(u - mean) - 0.5) / Math.sqrt(variance);

  return Math.min(1, 2 * (1 - normalCdf(z)));
}

function normalCdf(
  z: number
): number {
  const t = 1 / (1 + (0.3275911 * z / Math.SQRT2));
  const polynomial = t * (0.254829592 +
    (t * (-0.284496736 + (t * (1.421413741 + (t * (-1.453152027 + (t * 1.061405429))))))));
  const erf = 1 - (polynomial * Math.exp(-(z * z) / 2));

  return (1 + erf) / 2;
}
