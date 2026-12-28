const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: { colors: { bg: v('bg'), surface: v('surface'), subtle: v('subtle'), strong: v('strong'), 'accent-hover': v('hover'), ink: v('ink'), muted: v('muted'), line: v('line'), accent: v('accent'), 'on-accent': v('on-accent') } } },
};
