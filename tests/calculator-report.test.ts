import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Results } from "../src/components/calculator/report";
import { calculatePortfolio, resultForDraft, type Calculation } from "../src/calculator/calculation";
import { editWorkload, exampleDraft, type CalculatorDraft } from "../src/calculator/draft";
import { usd } from "../src/calculator/labels";
import { spendingStatus, validateDraft, type Field } from "../src/calculator/validation";
import { classifySavings, optimisePortfolio } from "../src/optimisation";

const noop = () => {};
const example = () => exampleDraft();
function patch(draft: CalculatorDraft, changes: Partial<CalculatorDraft["workloads"][number]>) {
  return editWorkload(draft, { ...draft.workloads[0], ...changes }, Object.keys(changes)[0] as Field);
}

function submit(draft: CalculatorDraft) {
  const { submission } = validateDraft(draft);
  if (!submission) throw new Error("Expected a valid calculator submission");
  return submission;
}

function render(calculation: Calculation, draft: CalculatorDraft) {
  return renderToStaticMarkup(createElement(Results, {
    calculation, names: new Map(draft.workloads.map(({ id, name }) => [id, name])), onEdit: noop,
  }));
}

function dashboard(draft: CalculatorDraft) {
  return render(calculatePortfolio(submit(draft)), draft);
}

function block(markup: string, id: string, endTag: string) {
  const start = markup.indexOf(`id="${id}"`);
  expect(start).toBeGreaterThan(-1);
  return markup.slice(start, markup.indexOf(endTag, start));
}

describe("calculator dashboard rendering", () => {
  it("shows the evidence basis and an explicit Frontier gap without lowering the requirement", () => {
    const markup = dashboard(patch(example(), { taskType: "summarisation" }));
    expect(markup).toContain("Quality tiers are evidence-based engineering assessments");
    expect(markup).toContain("No qualifying Frontier model is available for this task");
    expect(markup).toContain("Model in the retained baseline");
    expect(markup).toContain("Quality evidence");
  });

  it("leads with the annual savings for the $900 example and shows every operational metric", () => {
    const markup = dashboard(example());
    const summary = block(markup, "portfolio-summary", "</section>");
    expect(summary).toContain('Projected annual savings</h3><p class="result-annual">$2,700.00');
    expect(summary).toContain("Current monthly cost</dt><dd>$900.00");
    expect(summary).toContain("Optimised monthly cost</dt><dd>$675.00");
    expect(summary).toContain("Monthly savings</dt><dd>$225.00");
    expect(summary).toContain("Percentage savings</dt><dd>25%");
    const comparison = block(markup, "spending-comparison-title", "</figure>");
    expect(comparison).toContain("Current</dt><dd>$900.00");
    expect(comparison).toContain("Optimised</dt><dd>$675.00");
    expect(comparison).toContain('style="width:75%"');
    expect(markup).toContain("Same-model optimisation");
    expect(markup).toContain("Must stay frontier");
    expect(markup).toContain("Frontier tier");
  });

  it("shows the existing multi-workload example with weighted portfolio figures and the zero-priced workload", () => {
    const draft = example();
    const [first] = draft.workloads;
    const markup = dashboard({ ...draft, workloads: [first,
      { ...first, id: "zero", name: "Idle workload", monthlyRequests: "0" },
      { ...first, id: "another", name: "Second priced workload" },
    ] });
    const summary = block(markup, "portfolio-summary", "</section>");
    for (const amount of ["$5,400.00", "$1,800.00", "$1,350.00", "$450.00", "25%"]) expect(summary).toContain(amount);
    expect(summary).toContain("3 workloads");
    expect(markup).toMatch(/Idle workload.*?Current monthly cost<\/dt><dd>\$0\.00/);
  });

  it("explains the null percentage for a zero baseline and shows zero-width spending tracks", () => {
    const markup = dashboard(patch(example(), { monthlyRequests: "0" }));
    const summary = block(markup, "portfolio-summary", "</section>");
    expect(summary).toContain("No operational savings found");
    expect(summary).toContain("Percentage savings</dt><dd>Unavailable");
    expect(summary).toContain("Current cost is zero.");
    expect(summary).toContain("Annual savings</dt><dd>$0.00");
    expect(block(markup, "spending-comparison-title", "</figure>")).not.toContain('style="width:');
    expect(markup).not.toMatch(/NaN|Infinity/);
  });

  it("shows a meaningful attribution empty state for spending with no saving", () => {
    const markup = dashboard(patch(example(), { batchEligiblePercent: "0" }));
    expect(markup).toContain("No recommended change");
    expect(markup).toContain("Percentage savings</dt><dd>0%");
    expect(block(markup, "savings-attribution-title", "</figure>")).toContain("No strategy changed the monthly cost");
  });

  it("labels a negative net saving as an increase and preserves the negative values", () => {
    const draft = example();
    const calculation = calculatePortfolio(submit(draft));
    const { result } = calculation;
    if (result.kind !== "success") throw new Error("Expected priced workload");
    const markup = render({ classification: classifySavings({ kind: "success", monthlySavings: -90 }),
      result: { ...result, totals: { ...result.totals, operationalMonthlyCost: 990, monthlySavings: -90,
        annualSavings: -1080, savingsPercentage: -10, attribution: { modelSwitch: 0, routing: 0, caching: -90, batching: 0 } } },
    }, draft);
    const summary = block(markup, "portfolio-summary", "</section>");
    expect(summary).toContain("Projected spending increase");
    expect(summary).toContain("Annual savings</dt><dd>-$1,080.00");
    expect(summary).toContain("Percentage savings</dt><dd>-10%");
    const attribution = block(markup, "savings-attribution-title", "</figure>");
    expect(attribution).toContain("Cost increases extend left of zero.");
    expect(attribution).toContain('style="width:50%;right:50%"');
  });

  it("distinguishes tiny nonzero amounts from zero and displays large valid costs", () => {
    const tiny = dashboard(patch(example(), { monthlyRequests: "1", inputTokensPerRequest: "1", outputTokensPerRequest: "0" }));
    expect(tiny).toContain("Current monthly cost</dt><dd>&lt;$0.01");
    expect(usd(-0)).toBe("$0.00");
    expect(usd(-0.001)).toBe("−<$0.01");
    const large = patch(example(), { monthlyRequests: String(Number.MAX_SAFE_INTEGER), inputTokensPerRequest: "1", outputTokensPerRequest: "0" });
    const calculation = calculatePortfolio(submit(large));
    if (calculation.result.kind !== "success") throw new Error("Expected priced workload");
    const markup = render(calculation, large);
    expect(markup).toContain(`Current monthly cost</dt><dd>${usd(calculation.result.totals.currentMonthlyCost)}`);
    expect(markup).not.toMatch(/NaN|Infinity/);
  });

  const scheduled = (draft: CalculatorDraft) => ({
    ...draft.workloads[0], id: "time", name: "Scheduled workload", providerId: "deepseek" as const, modelKey: "deepseek:deepseek-v4-pro",
  });

  it("labels partial subtotals and offers a targeted edit without full annual savings", () => {
    const draft = example();
    const markup = dashboard({ ...draft, workloads: [...draft.workloads, scheduled(draft)] });
    expect(markup).toContain("1 of 2 workloads priced");
    expect(markup).toContain("Current monthly subtotal</dt><dd>$900.00");
    expect(markup).toContain("Monthly savings on priced workloads</dt><dd>$225.00");
    expect(markup).not.toContain('class="result-annual"');
    expect(markup).toContain("Edit Scheduled workload");
    expect(markup).toContain("Enter a representative UTC date and time");
    expect(markup).toContain("Complete your estimate");
    expect(spendingStatus(validateDraft({ ...draft, workloads: [...draft.workloads, scheduled(draft)] }), false)).toBe("Pricing unresolved");
  });

  it("omits numeric totals and charts for a fully unresolved report", () => {
    const draft = example();
    const markup = dashboard({ ...draft, workloads: [scheduled(draft)] });
    expect(markup).toContain("Portfolio pricing unresolved");
    expect(markup).toContain("0 of 1 workloads priced");
    expect(markup).not.toMatch(/result-metrics|spending-comparison-title|result-annual|\$0\.00/);
    expect(markup).toContain("Edit Scheduled workload");
  });

  it("uses the engine attribution order and separates conditional commitment from the operational total", () => {
    const markup = dashboard(example());
    const chart = block(markup, "savings-attribution-title", "</figure>");
    expect(chart).toMatch(/Model switching.*Request routing.*Prompt caching.*Batch processing/);
    expect(chart).toContain("Batch processing</dt><dd>$225.00");
    expect(chart).toContain("Operational monthly savings</dt><dd>$225.00");
    expect(chart).not.toContain("$90.00");
    const conditional = block(markup, "conditional-title", "</section>");
    expect(conditional).toContain("$90.00 / month");
    expect(conditional).toContain("assumed 20% discount");
  });

  it("shows hypothetical routing only in the conditional section", () => {
    const draft = patch(example(), { taskType: "chat", qualityRequirement: "good_enough_is_fine", batchEligiblePercent: "0" });
    const withCrossProvider = { ...draft, preferences: { ...draft.preferences, allowCrossProvider: true } };
    const markup = dashboard(withCrossProvider);
    expect(block(markup, "conditional-title", "</section>")).toContain("assumed 30% of easy requests");
    expect(block(markup, "savings-attribution-title", "</figure>")).toContain("Request routing</dt><dd>$0.00");
    expect(markup).not.toContain("Recommended routing models");
  });

  it("renders the negative cache contribution on the left of the signed chart", () => {
    const draft = example();
    const [workload] = submit(draft).workloads;
    const result = optimisePortfolio([{ ...workload, modelKey: "groq:openai/gpt-oss-120b",
      taskType: "chat", qualityRequirement: "good_enough_is_fine", cache: { readTokensPerRequest: 1000 },
    }], { allowModelSwitch: false });
    if (result.kind !== "success") throw new Error("Expected priced workload");
    const chart = block(render({ result, classification: classifySavings(result) }, draft), "savings-attribution-title", "</figure>");
    expect(result.totals.attribution.caching).toBeLessThan(0);
    expect(chart).toContain(`Prompt caching</dt><dd>${usd(result.totals.attribution.caching)}`);
    expect(chart).toContain("right:50%");
    expect(chart).toContain(`Operational monthly savings</dt><dd>${usd(result.totals.monthlySavings)}`);
  });

  it("lists only the eligible alternatives returned and identifies the recommended model and task tier", () => {
    const constrained = dashboard(example());
    expect(constrained).toMatch(/Eligible model alternatives \([0-2]\)/);
    expect(constrained).not.toContain("Recommended primary model");
    const draft = patch(example(), { taskType: "chat", qualityRequirement: "good_enough_is_fine", batchEligiblePercent: "0" });
    const markup = dashboard({ ...draft, preferences: { ...draft.preferences, allowCrossProvider: true } });
    expect(markup).toContain("Eligible model alternatives (3)");
    expect(markup).toContain("Standard uncached prices");
    expect(markup).toMatch(/Claude Haiku 5\.5.*?Standard tier.*?Recommended primary model.*?\$45\.00/);
    expect(markup).toContain("Good enough is fine");
  });

  it.each([
    [49.99, "Price-drop alerts"],
    [50, "Put your savings report to work"],
    [1000, "Put your savings report to work"],
    [1000.01, "Meterline consultation"],
  ])("renders the CTA selected by the engine for %s monthly savings", (monthlySavings, heading) => {
    const draft = example();
    const calculation = calculatePortfolio(submit(draft));
    const classification = classifySavings({ kind: "success", monthlySavings });
    const markup = render({ ...calculation, classification }, draft);
    expect(block(markup, "report-next-steps", "</section>")).toContain(heading);
  });

  it("rejects the previous dashboard after changing the draft", () => {
    const draft = example();
    const completed = { source: draft, calculation: calculatePortfolio(submit(draft)) };
    expect(resultForDraft(completed, draft)).toBe(completed.calculation);
    expect(resultForDraft(completed, patch(draft, { monthlyRequests: "40000" }))).toBeNull();
  });
});
