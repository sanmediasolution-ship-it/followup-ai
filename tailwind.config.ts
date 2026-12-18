import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--ink) / <alpha-value>)',
        page: 'rgb(var(--page) / <alpha-value>)',
        panel: 'rgb(var(--panel) / <alpha-value>)',
        card: 'rgb(var(--card) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        lime: { DEFAULT: '#E6F53A', deep: '#D2E61C' },
        violet: { DEFAULT: '#7B4DFF', deep: '#4B2BDC', soft: '#B35CFF' },
        lav: 'rgb(var(--lav) / <alpha-value>)',
        sun: 'rgb(var(--sun) / <alpha-value>)',
        mint: '#3ED9C5',
        ok: '#24C78A',
        warn: '#FFB547',
        bad: '#FF5B6B',
      },
      fontFamily: { sans: ['var(--font-sans)', 'Schibsted Grotesk Variable', 'system-ui', 'sans-serif'] },
      borderRadius: { xl2: '20px', xl3: '28px' },
      boxShadow: {
        float: '0 18px 40px -12px rgba(30, 20, 80, 0.28)',
        pop: '0 4px 0 0 rgb(var(--ink))',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        floaty: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        gradient: { '0%,100%': { backgroundPosition: '0% 50%' }, '50%': { backgroundPosition: '100% 50%' } },
      },
      animation: { floaty: 'floaty 6s ease-in-out infinite', gradient: 'gradient 14s ease infinite' },
    },
  },
  plugins: [],
};
export default config;
