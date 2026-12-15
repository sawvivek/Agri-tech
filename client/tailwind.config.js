/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        surface: 'var(--bg-surface)',
        card: 'var(--bg-card)',
        muted: 'var(--bg-muted)',
        ink: 'var(--text-primary)',
        inkMuted: 'var(--text-secondary)',
        borderLine: 'var(--border-color)',
        brand: 'var(--accent-green)',
        brandStrong: 'var(--accent-green-strong)',
        caution: 'var(--accent-amber)',
        danger: 'var(--accent-red)',
        info: 'var(--accent-blue)'
      }
    }
  },
  plugins: []
};
