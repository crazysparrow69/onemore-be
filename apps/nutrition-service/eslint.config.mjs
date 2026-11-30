// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import path from 'node:path';
import tseslint from 'typescript-eslint';

const SLICE =
  /^(db\/schema|common|config|db|logger|popularity|modules\/[^/]+)(?=\/|$)/;
const DIRECT_IMPORTS = new Set();
const SOURCE_ROOT = path.join(import.meta.dirname, 'src');

function sliceOf(file) {
  const relative = path.relative(SOURCE_ROOT, file).split(path.sep).join('/');
  return { relative, slice: SLICE.exec(relative)?.[1] };
}

const publicApi = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      deep: 'Import from the public API of "{{slice}}" (its index.ts).',
    },
  },
  create(context) {
    function check(node) {
      const source = node.source?.value;
      if (typeof source !== 'string' || !source.startsWith('.')) {
        return;
      }
      const target = sliceOf(
        path.resolve(path.dirname(context.filename), source),
      );
      if (
        !target.slice ||
        target.slice === sliceOf(context.filename).slice ||
        target.relative === target.slice ||
        target.relative === `${target.slice}/index` ||
        DIRECT_IMPORTS.has(target.relative)
      ) {
        return;
      }
      context.report({
        node: node.source,
        messageId: 'deep',
        data: { slice: target.slice },
      });
    }
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  },
};

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs', 'dist/**', 'coverage/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../*/*.repository', '**/modules/*/*.repository'],
              message:
                'Repositories are private to their module: go through its service.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    plugins: { local: { rules: { 'public-api': publicApi } } },
    rules: { 'local/public-api': 'error' },
  },
  {
    files: ['**/*.spec.ts', '**/*-spec.ts', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/no-unnecessary-type-parameters': 'off',
    },
  },
  {
    rules: {
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/no-extraneous-class': [
        'error',
        { allowWithDecorator: true },
      ],
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      "prettier/prettier": ["error", { endOfLine: "auto" }],
    },
  },
);
