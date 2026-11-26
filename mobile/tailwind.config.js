/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: 'var(--color-canvas)',
        surface: 'var(--color-surface)',
        'surface-muted': 'var(--color-surface-muted)',
        ink: 'var(--color-ink)',
        'ink-muted': 'var(--color-ink-muted)',
        line: 'var(--color-line)',
        brand: 'var(--color-brand)',
        'brand-fg': 'var(--color-brand-fg)',
        'brand-soft': 'var(--color-brand-soft)',
        lavender: 'var(--color-lavender)',
        'lavender-soft': 'var(--color-lavender-soft)',
        mint: 'var(--color-mint)',
        'mint-soft': 'var(--color-mint-soft)',
        peach: 'var(--color-peach)',
        'peach-soft': 'var(--color-peach-soft)',
        sos: 'var(--color-sos)',
        'sos-soft': 'var(--color-sos-soft)',
      },
    },
  },
  plugins: [],
};
