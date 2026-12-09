import type { Config } from 'tailwindcss'

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0f2854',
        paymeo: {
          50: '#eaf3ff',
          100: '#c5ddff',
          600: '#0461e5',
          700: '#07379d',
        },
        mint: {
          50: '#e8faf3',
          200: '#b4f1dd',
          600: '#087454',
          700: '#087454',
        },
      },
      boxShadow: {
        soft: '0 14px 36px rgba(15, 40, 84, 0.07)',
      },
    },
  },
  plugins: [],
} satisfies Config
