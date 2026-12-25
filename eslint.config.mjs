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
    // PRD G.9 #5: the live exam shell (app/(exam)/** and components/exam/live/**) must never be able to import an
    // answer-bearing module. Answers reach a finished attempt only through dto/exam/result and lib/exams/result.
    files: [
      'apps/web/src/app/(exam)/**/*.{ts,tsx}',
      'apps/web/src/components/exam/live/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...AI_PATTERNS.map((group) => ({
              group: [group],
              message: 'AI code lives only in tools/content-cli.',
            })),
            {
              group: [
                '**/dto/exam/result',
                '**/lib/exams/result',
                '**/lib/exams/score',
                '**/dto/student/reveal',
                '**/dto/student/practice-check',
                '**/lib/reveal/reveal',
                '**/lib/practice/check',
                '**/lib/practice/record',
                '@hsc/db',
              ],
              message:
                'The live exam shell must not import answer-bearing modules or the database (PRD G.9 #5).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.mjs', 'scripts/**'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', URL: 'readonly' } },
  },
);
