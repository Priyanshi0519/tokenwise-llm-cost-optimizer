// Interpret the shortest decimal representation of a validated number.
function decimalParts(value: number, places = 0) {
  const [coefficient, exponent = "0"] = String(value).split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  return {
    units: BigInt(whole + fraction),
    scale: BigInt(10) ** BigInt(fraction.length + places - Number(exponent)),
  };
}

/** Allocate a validated safe count using a fraction or percentage. */
export function allocateDecimal(count: number, share: number, unit: "fraction" | "percent", rounding: "floor" | "ceil" = "floor") {
  if (share === 0 || count === 0) return 0;
  const { units, scale } = decimalParts(share, unit === "percent" ? 2 : 0);
  const numerator = BigInt(count) * units;
  return Number((numerator + (rounding === "ceil" ? scale - BigInt(1) : BigInt(0))) / scale);
}

export function disjointCacheShares(hitRate: number, writeRate: number) {
  // The field schemas report invalid rates before they can reach allocation.
  if (hitRate < 0 || hitRate > 1 || writeRate < 0 || writeRate > 1) return true;
  const hit = decimalParts(hitRate);
  const write = decimalParts(writeRate);
  return hit.units * write.scale + write.units * hit.scale <= hit.scale * write.scale;
}
