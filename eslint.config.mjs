import { defineConfig } from 'eslint/config';
import eslint from '@eslint/js';
import angular from 'angular-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/.angular/**',
      '**/node_modules/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },

  // Every TypeScript file: type-aware strict rules, as in the ecom project.
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        // playwright.config.ts sits outside every tsconfig's include: lint it with the e2e settings (node types, strict).
        projectService: {
          allowDefaultProject: ['apps/web/playwright.config.ts'],
          defaultProject: 'apps/web/e2e/tsconfig.json',
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-console': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { requireDefaultForNonUnion: true, considerDefaultExhaustiveForUnions: false },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },

  // Nest needs runtime classes for DI tokens and decorator metadata: type-only imports would erase them.
  // Across folders the API imports through #modules/* and #shared/* (package.json "imports"), never "../".
  {
    files: ['apps/api/src/**/*.ts'],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'off',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^\\.\\./',
              message: 'Import across folders with #modules/… or #shared/…, not ../',
            },
          ],
        },
      ],
    },
  },

  // In-memory and fake adapters implement async ports with synchronous bodies on purpose.
  {
    files: ['apps/api/src/modules/*/repository/in-memory-*.ts', 'apps/api/src/modules/*/gateway/fake-*.ts'],
    rules: { '@typescript-eslint/require-await': 'off' },
  },

  // Angular components and templates.
  {
    files: ['apps/web/src/**/*.ts'],
    extends: [angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: ['app', 'hlm'], style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: ['app', 'hlm'], style: 'camelCase' },
      ],
    },
  },

  // spartan helm (generated into the repo, owned by us): its inputs are aliased on purpose (e.g. `class`).
  {
    files: ['apps/web/src/shared/ui/**/*.ts'],
    rules: { '@angular-eslint/no-input-rename': 'off' },
  },
  {
    files: ['apps/web/src/**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
  },

  // CommonJS scripts.
  {
    files: ['**/*.cjs'],
    extends: [eslint.configs.recommended],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
  {
    files: ['**/*.mjs'],
    extends: [eslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },

  prettier,
);
