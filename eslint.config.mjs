import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const AI_PATTERNS = [
  '@anthropic-ai/*',
  'openai',
  '@google/generative-ai',
  '@google/genai',
  '@ai-sdk/*',
  'langchain',
  '@langchain/*',
  'groq-sdk',
  'cohere-ai',
  '@mistralai/*',
];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/.next-*/**',
      '**/e2e/.results/**',
      '**/node_modules/**',
      'packages/db/src/generated/**',
      'next-env.d.ts',
      '**/next-env.d.ts',
      'coverage/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': 'allow-with-description', minimumDescriptionLength: 10 },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='$queryRawUnsafe']",
          message: '$queryRawUnsafe is forbidden; use $queryRaw tagged templates.',
        },
        {
          selector: "CallExpression[callee.property.name='$executeRawUnsafe']",
          message: '$executeRawUnsafe is forbidden; use $executeRaw tagged templates.',
        },
      ],
    },
  },
  {
    // No runtime AI: only tools/content-cli may import AI SDKs (CLAUDE.md hard rule).
    files: ['apps/**/*.{ts,tsx}', 'packages/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: AI_PATTERNS.map((group) => ({
            group: [group],
            message: 'AI code lives only in tools/content-cli.',
          })),
        },
      ],
    },
  },
  {
    files: ['**/*.mjs', 'scripts/**'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', URL: 'readonly' } },
  },
);
