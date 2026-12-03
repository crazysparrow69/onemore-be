export const DEFAULT_LIMIT = 50;

export const MAX_LIMIT = 100;

export const MAX_EXERCISES_PER_PLAN = 50;

export const MAX_SETS_PER_EXERCISE = 50;

export const MIN_REST_SECONDS = 5;

export const MAX_REST_SECONDS = 600;

export const MAX_WEIGHT_KG = 1000;

export const MAX_REPS = 1000;

export const MAX_DURATION_S = 24 * 60 * 60;

export const MAX_DISTANCE_M = 1_000_000;

export const UPPER_LETTERS = 'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯЫЭЁ';

export const LOWER_LETTERS = 'абвгґдеєжзиіїйклмнопрстуфхцчшщьюяыэе';

export const APOSTROPHES = 'ʼ’‘`';

export const SEPARATORS = '-_()[]{},./\\:;!?"+&*';

export const TRANSLATE_FROM = `${UPPER_LETTERS}ё${APOSTROPHES}${SEPARATORS}`;

export const TRANSLATE_TO = `${LOWER_LETTERS}е${"'".repeat(APOSTROPHES.length)}${' '.repeat(SEPARATORS.length)}`;

export const MIN_STEM_LENGTH = 4;

export const MAX_CUT = 3;

export const MIN_LENGTH_FOR_STEMMING = 5;

export const MAX_WORDS = 8;

export const MAX_CUSTOM_EXERCISES = 500;

export const MAX_PRIMARY_MUSCLES = 3;

export const MAX_INSTRUCTION_STEPS = 20;

export const MAX_STEP_LENGTH = 500;

export const UNDETERMINED_COLLATION = 'und-x-icu';

export const MAX_ALIASES = 10;

export const MAX_ALIAS_LENGTH = 80;

export const CATALOG_DEFAULT_LIMIT = 30;

export const CATALOG_MAX_LIMIT = 100;

export const CATALOG_STATUSES = ['active', 'archived'] as const;

export const CATALOG_SEARCH_MAX_LENGTH = 80;

export const LIKE_WILDCARD = /[\\%_]/g;
