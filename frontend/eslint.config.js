import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import importPlugin from 'eslint-plugin-import';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Feature boundaries
// ---------------------------------------------------------------------------
// Every folder in src/features is a feature. A feature may only reach into
// ANOTHER feature through that feature's index.ts. Zones are generated, so a
// new feature folder is covered automatically.
const FEATURES = fs
  .readdirSync(path.join(rootDir, 'src/features'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const featureZones = FEATURES.flatMap((target) =>
  FEATURES.filter((from) => from !== target).map((from) => ({
    target: `./src/features/${target}`,
    from: `./src/features/${from}`,
    except: ['./index.ts'],
    message: `Feature "${target}" may only import "${from}" through its public entry: '@/features/${from}'.`,
  })),
);

const DEEP_FEATURE_IMPORT = {
  group: ['@/features/*/*', '@/features/*/**'],
  message:
    "Import a feature only through its public index ('@/features/<name>'). Inside a feature, use relative imports.",
};

// ---------------------------------------------------------------------------

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules', 'public'] },

  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  importPlugin.flatConfigs.recommended,
  importPlugin.flatConfigs.typescript,
  jsxA11y.flatConfigs.recommended,

  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: rootDir,
      },
    },
    plugins: { 'react-hooks': reactHooks },
    settings: {
      'import/resolver': {
        typescript: { project: path.join(rootDir, 'tsconfig.app.json') },
        node: true,
      },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,

      // TypeScript already resolves modules; keep the import plugin for ordering + boundaries.
      'import/no-unresolved': 'off',
      'import/named': 'off',
      'import/no-named-as-default-member': 'off',
      'import/no-duplicates': 'error',
      'import/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', ['sibling', 'index']],
          pathGroups: [{ pattern: '@/**', group: 'internal' }],
          pathGroupsExcludedImportTypes: ['builtin'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],

      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      'no-console': ['warn', { allow: ['warn', 'error'] }],

      // Feature boundaries — layer 1: no deep alias imports into any feature.
      'no-restricted-imports': ['error', { patterns: [DEEP_FEATURE_IMPORT] }],
      // Feature boundaries — layer 2: no relative/alias reach into another feature's internals.
      'import/no-restricted-paths': ['error', { zones: featureZones, basePath: rootDir }],
    },
  },

  // Features: may use @/components, @/lib, other features' index — and from
  // src/app ONLY the path constants (src/app/router/routes.ts).
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            DEEP_FEATURE_IMPORT,
            {
              regex: '^@/app(?!/router/routes$)(/.*)?$',
              message: "Features may only import '@/app/router/routes' from the app layer.",
            },
          ],
        },
      ],
    },
  },

  // Shared layers must not depend on features or the app shell.
  {
    files: ['src/lib/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/features', '@/features/**', '@/app', '@/app/**'],
              message:
                'src/lib and src/components are shared layers: they must not import features or the app shell.',
            },
          ],
        },
      ],
    },
  },

  // Tests may use non-null assertions and looser typing.
  {
    files: ['src/**/*.test.{ts,tsx}', 'src/test/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },

  // Plain JS config files are not part of a TS project.
  {
    files: ['**/*.{js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      ...tseslint.configs.disableTypeChecked.languageOptions,
      globals: { ...globals.node },
    },
  },

  prettier,
);
