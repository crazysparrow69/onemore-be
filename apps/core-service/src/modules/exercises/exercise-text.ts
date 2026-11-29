import {
  TRANSLATE_FROM,
  TRANSLATE_TO,
  MIN_STEM_LENGTH,
  MAX_CUT,
  MIN_LENGTH_FOR_STEMMING,
  MAX_WORDS,
} from './exercises.constants';

const CHARACTER_MAP = new Map(
  Array.from(TRANSLATE_FROM).map((char, index) => [
    char,
    Array.from(TRANSLATE_TO)[index] ?? char,
  ]),
);

export function normalizeText(value: string): string {
  return Array.from(value.toLowerCase())
    .map((char) => CHARACTER_MAP.get(char) ?? char)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(value: string): string[] {
  return normalizeText(value)
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .split(' ')
    .filter((word) => word.length > 0);
}

export function searchWords(query: string | undefined): string[] {
  return tokenize(query ?? '').slice(0, MAX_WORDS);
}

export function wordVariants(word: string): string[] {
  const variants = [word];
  if (word.length < MIN_LENGTH_FOR_STEMMING) {
    return variants;
  }
  for (let cut = 1; cut <= MAX_CUT; cut += 1) {
    if (word.length - cut >= MIN_STEM_LENGTH) {
      variants.push(word.slice(0, word.length - cut));
    }
  }
  return variants;
}
