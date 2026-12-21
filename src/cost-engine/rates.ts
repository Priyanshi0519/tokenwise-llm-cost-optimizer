import { getNumericRate } from "../catalogue/pricing-conditions";
import type { PricingRate, ReadonlyData } from "../catalogue/schemas";

export type RateCharge =
  | { kind: "success"; cost: number }
  | { kind: "unsupported_feature" | "unresolved_pricing"; message: string }
  | { kind: "invalid_input"; message: string };

/** Price monthly tokens, or monthly token-hours for storage, in the selected rate unit. */
export function calculateRateCharge(
  quantity: number,
  rate: ReadonlyData<PricingRate> | undefined,
  tokensPerRateUnit: number,
): RateCharge {
  if (!Number.isFinite(quantity) || quantity < 0 || !Number.isSafeInteger(tokensPerRateUnit) || tokensPerRateUnit <= 0) {
    return { kind: "invalid_input", message: "Usage must be finite and non-negative and the rate unit must be a positive safe integer" };
  }
  if (quantity === 0) return { kind: "success", cost: 0 };
  const value = rate === undefined ? null : getNumericRate(rate);
  if (value === null) {
    return {
      kind: rate?.status === "unsupported" || rate?.status === "not_applicable" ? "unsupported_feature" : "unresolved_pricing",
      message: rate?.explanation ?? "No verified rate is available for this usage",
    };
  }
  const cost = (quantity / tokensPerRateUnit) * value;
  if (!Number.isFinite(cost) || cost < 0 || (value > 0 && cost === 0)) {
    return { kind: "invalid_input", message: "Charge is outside the supported numeric range" };
  }
  return { kind: "success", cost };
}
