import eslint from '@eslint/js'
import tseslint from 'typescript-eslint'
import globals from 'globals'
import { importX, createNodeResolver } from 'eslint-plugin-import-x'
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'
import promise from 'eslint-plugin-promise'
import sonarjs from 'eslint-plugin-sonarjs'
import unicorn from 'eslint-plugin-unicorn'
import prettier from 'eslint-config-prettier/flat'
import platformImports from './scripts/eslint/platform-imports.mjs'

const project = './tsconfig.json'
const typescript = ['{src,tests,scripts,server}/**/*.{ts,tsx}', '*.config.ts']
const focusedTests = {
  selector: "CallExpression[callee.type='MemberExpression'][callee.property.name='only']",
  message: 'Уберите .only, чтобы выполнялись все тесты.',
}
const unsafeMap = {
  selector:
    "CallExpression[callee.type='MemberExpression'][callee.property.name='map']:matches([arguments.0.name='parseInt'],[arguments.0.object.name='Number'][arguments.0.property.name='parseInt'])",
  message: 'map передаёт индекс как основание системы счисления. Задайте основание явно.',
}

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      'dist/**',
      'coverage/**',
      '.local/**',
      'test-results/**',
      'playwright-report/**',
      '.cache/**',
    ],
  },
  eslint.configs.recommended,
  {
    files: [...typescript, '**/*.{js,mjs,cjs}'],
    plugins: { 'import-x': importX, sonarjs, unicorn, promise },
    settings: {
      'import-x/resolver-next': [createNodeResolver(), createTypeScriptImportResolver({ project })],
    },
    rules: {
      'import-x/no-duplicates': 'error',
      'import-x/no-unresolved': ['error', { includeTypes: true }],
      'no-async-promise-executor': 'error',
      'no-promise-executor-return': 'error',
      'sonarjs/no-all-duplicated-branches': 'error',
      'unicorn/no-invalid-fetch-options': 'error',
      'promise/no-multiple-resolved': 'error',
      'no-restricted-syntax': ['error', unsafeMap],
    },
  },
  {
    files: typescript,
    extends: tseslint.configs.recommended,
    languageOptions: { parserOptions: { project, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'all',
          argsIgnorePattern: '^_',
          caughtErrors: 'all',
          reportUsedIgnorePattern: true,
        },
      ],
      '@typescript-eslint/return-await': ['error', 'in-try-catch'],
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: false }],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}', '{scripts,server,tests}/**/*.ts', '*.config.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    rules: {
      'no-restricted-globals': ['error', 'Buffer', 'process', '__dirname', '__filename', 'require'],
    },
  },
  {
    files: [
      'src/{story,engine,catalog}.ts',
      'src/stories/**/*.ts',
      'src/app/navigation.ts',
      'src/library/status.ts',
    ],
    plugins: { boundaries: { rules: { 'platform-imports': platformImports } } },
    rules: {
      'boundaries/platform-imports': [
        'error',
        { packages: ['@vkontakte/vk-bridge', 'react', 'react-dom', 'fastify', 'pg'] },
      ],
    },
  },
  {
    files: ['tests/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', unsafeMap, focusedTests] },
  },
  prettier,
)
