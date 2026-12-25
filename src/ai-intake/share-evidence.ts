export type ShareField = "batch" | "prefix";

const percentToken = /(?<![\w.,+\-−])((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)\s*(%|percent\b|per cent\b)/gi;
const fieldContext: Record<ShareField, RegExp> = {
  batch: /\bbatch(?:es|ed|ing)?\b/i,
  prefix: /\b(?:repeated?|reusing|reuse|reusable|prefix)\b/i,
};

export function parseSharePercentage(text: string): number | null {
  const matches = [...text.matchAll(percentToken)];
  const saysHalf = /\bhalf\b/i.test(text);
  if (matches.length > 1) return null;
  if (matches.length === 0) return saysHalf ? 50 : null;
  const match = matches[0];
  if (/(?:[+\-−]|\b(?:plus|minus|negative))\s*$/i.test(text.slice(0, match.index))) return null;
  const value = Number(match[1].replaceAll(",", ""));
  return saysHalf && value !== 50 ? null : value;
}

export function hasShareContext(text: string, field: ShareField) {
  return fieldContext[field].test(text);
}

export function hasShareClaim(text: string) {
  return /\bhalf\b|\d\s*(?:%|percent\b|per cent\b)/i.test(text);
}

export function isShareEvidence(text: string, field: ShareField, description: string) {
  return text.length > 0 && text.length <= 160 && description.includes(text) &&
    hasShareContext(text, field) && parseSharePercentage(text) !== null &&
    !/\b(?:maybe|possibly|perhaps|depends|might|could|would|not|never|rather than|instead of)\b/i.test(text);
}

export function findShareEvidence(description: string, field: ShareField, expected?: number) {
  const candidates: { quote: string; value: number }[] = [];
  const sentence = /[^.!?;\n]+(?:[.!?;]|$)/g;
  for (const match of description.matchAll(sentence)) {
    const quote = match[0].trim();
    if (!isShareEvidence(quote, field, description)) continue;
    const value = parseSharePercentage(quote);
    if (value !== null && (expected === undefined || value === expected)) candidates.push({ quote, value });
  }
  const values = new Set(candidates.map(candidate => candidate.value));
  if (!candidates.length || values.size !== 1) return null;
  return candidates[0];
}
