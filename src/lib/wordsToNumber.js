// Lightweight spoken-number → integer parser for mental math range (~-999 to 999)
// Handles both digit strings ("14") and spoken words ("fourteen", "negative three")
// Also handles common Speech API misrecognitions ("to" → 2, "for" → 4, etc.)

const ONES = {
  zero: 0, oh: 0,
  one: 1, won: 1,
  two: 2, to: 2, too: 2, tu: 2,
  three: 3, tree: 3, free: 3,
  four: 4, for: 4, fore: 4,
  five: 5, hive: 5,
  six: 6, sex: 6, sic: 6,
  seven: 7,
  eight: 8, ate: 8,
  nine: 9, nein: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

export function wordsToNumber(raw) {
  if (raw == null) return NaN;
  const s = String(raw).trim().toLowerCase();
  if (s === "") return NaN;

  // If it's already a number string (e.g. "14", "-3"), just parse it
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);

  // Handle "negative X" / "minus X"
  let negative = false;
  let text = s;
  if (text.startsWith("negative ") || text.startsWith("minus ")) {
    negative = true;
    text = text.replace(/^(negative|minus)\s+/, "");
  }

  // Normalize hyphens and extra whitespace
  text = text.replace(/-/g, " ").replace(/\s+/g, " ").trim();

  // Try direct lookup first (single word like "fourteen")
  if (ONES[text] !== undefined) return negative ? -ONES[text] : ONES[text];
  if (TENS[text] !== undefined) return negative ? -TENS[text] : TENS[text];

  const words = text.split(" ");
  let result = 0;
  let current = 0;
  let hasMatch = false;

  for (const w of words) {
    if (w === "hundred") {
      current = (current || 1) * 100;
      hasMatch = true;
    } else if (w === "and" || w === "a") {
      continue;
    } else if (ONES[w] !== undefined) {
      current += ONES[w];
      hasMatch = true;
    } else if (TENS[w] !== undefined) {
      current += TENS[w];
      hasMatch = true;
    } else {
      // Unrecognized word — try to extract any number from the string
      // Speech API sometimes returns "the 14" or "it's 7"
      const numMatch = s.match(/-?\d+/);
      if (numMatch) return parseInt(numMatch[0], 10);
      return NaN;
    }
  }

  if (!hasMatch) return NaN;
  result += current;
  return negative ? -result : result;
}
