// Convert integers to English words and generate all accepted speech forms

const ONES = ['zero','one','two','three','four','five','six','seven','eight','nine',
  'ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];

export function numberToWords(n) {
  if (n < 0) return 'negative ' + numberToWords(-n);
  if (n < 20) return ONES[n];
  if (n < 100) {
    const t = TENS[Math.floor(n / 10)];
    const o = n % 10;
    return o === 0 ? t : `${t} ${ONES[o]}`;
  }
  if (n < 1000) {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    return rem === 0 ? `${ONES[h]} hundred` : `${ONES[h]} hundred ${numberToWords(rem)}`;
  }
  return String(n); // fallback for large numbers
}

// Common misrecognitions the Speech API returns
const MISHEARINGS = {
  'one': ['won'],
  'two': ['to', 'too', 'tu'],
  'three': ['tree', 'free'],
  'four': ['for', 'fore'],
  'five': ['hive'],
  'six': ['sex', 'sic'],
  'eight': ['ate'],
  'nine': ['nein'],
  'forty': ['fourty'],
  'negative': ['minus'],
};

// Generate all forms the Speech API might return for a given answer
export function acceptedForms(n) {
  const forms = new Set();

  // Digit string: "14", "-3"
  forms.add(String(n));

  // Word form: "fourteen"
  const words = numberToWords(n);
  forms.add(words);

  // Hyphenated: "twenty-three"
  if (words.includes(' ')) {
    forms.add(words.replace(/ /g, '-'));
  }

  // For negative numbers, also accept "minus X"
  if (n < 0) {
    const pos = numberToWords(-n);
    forms.add('minus ' + pos);
    forms.add('negative ' + pos);
  }

  // Add mishearing variants
  const wordsArr = words.split(' ');
  if (wordsArr.length <= 3) {
    // Generate variants by substituting misheard words
    const variants = [wordsArr];
    for (let i = 0; i < wordsArr.length; i++) {
      const alts = MISHEARINGS[wordsArr[i]];
      if (alts) {
        const newVariants = [];
        for (const v of variants) {
          for (const alt of alts) {
            const copy = [...v];
            copy[i] = alt;
            newVariants.push(copy);
          }
        }
        variants.push(...newVariants);
      }
    }
    for (const v of variants) {
      forms.add(v.join(' '));
    }
  }

  return [...forms];
}

// Convert operator symbols to spoken words
const OP_WORDS = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided by' };

export function problemToWords(a, op, b) {
  return `${numberToWords(a)} ${OP_WORDS[op] || op} ${numberToWords(b)}`;
}
