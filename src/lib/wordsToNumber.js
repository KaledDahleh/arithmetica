// Lightweight spoken-number → integer parser for mental math range (~-999 to 999)

const ONES = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};

const TENS = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

export function wordsToNumber(raw) {
  if (raw == null) return NaN;
  const s = String(raw).trim().toLowerCase();
  if (s === "") return NaN;

  // If it's already a number string (e.g. "14", "-3"), just parse it
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);

  let negative = false;
  let text = s;
  if (text.startsWith("negative ") || text.startsWith("minus ")) {
    negative = true;
    text = text.replace(/^(negative|minus)\s+/, "");
  }

  // Normalize hyphens: "twenty-three" → "twenty three"
  text = text.replace(/-/g, " ").replace(/\s+/g, " ").trim();

  const words = text.split(" ");
  let result = 0;
  let current = 0;

  for (const w of words) {
    if (w === "hundred") {
      current = (current || 1) * 100;
    } else if (w === "and") {
      // skip "and" (e.g. "one hundred and three")
      continue;
    } else if (ONES[w] !== undefined) {
      current += ONES[w];
    } else if (TENS[w] !== undefined) {
      current += TENS[w];
    } else {
      return NaN; // unrecognized word
    }
  }

  result += current;
  return negative ? -result : result;
}
