import type { Config } from 'tailwindcss';

/**
 * Shared Tailwind v4 base config.
 *
 * Theme values are NOT defined here — they live as CSS variables in
 * apps/creator/app/globals.css under :root, and are referenced via
 * `var(--swi-*)`. This config only declares scanning paths and
 * the colour-token bridge into Tailwind utilities.
 *
 * VP Brand may refresh the warm palette at any time by editing
 * globals.css alone — no component edits required.
 */
const baseConfig: Partial<Config> = {
  theme: {
    extend: {
      colors: {
        swi: {
          bg: 'var(--swi-bg)',
          surface: 'var(--swi-surface)',
          'surface-warm': 'var(--swi-surface-warm)',
          border: 'var(--swi-border)',
          ink: 'var(--swi-ink)',
          'ink-muted': 'var(--swi-ink-muted)',
          'ink-soft': 'var(--swi-ink-soft)',
          accent: 'var(--swi-accent)',
          'accent-fg': 'var(--swi-accent-fg)',
          'accent-soft': 'var(--swi-accent-soft)',
          success: 'var(--swi-success)',
          warn: 'var(--swi-warn)',
          danger: 'var(--swi-danger)',
          'rating-k': 'var(--swi-rating-k)',
          'rating-t': 'var(--swi-rating-t)',
          'rating-m': 'var(--swi-rating-m)',
        },
      },
      fontFamily: {
        display: 'var(--swi-font-display)',
        body: 'var(--swi-font-body)',
        mono: 'var(--swi-font-mono)',
      },
      borderRadius: {
        swi: 'var(--swi-radius)',
        'swi-lg': 'var(--swi-radius-lg)',
      },
      boxShadow: {
        'swi-soft': 'var(--swi-shadow-soft)',
        'swi-card': 'var(--swi-shadow-card)',
      },
    },
  },
};

export default baseConfig;
