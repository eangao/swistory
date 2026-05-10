// @ts-check
import baseConfig from './index.js';

/** ESLint flat config for Next.js apps — extends base + Next's recommended rules. */
export default [
  ...baseConfig,
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      // Next.js-specific overrides go here.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
];
