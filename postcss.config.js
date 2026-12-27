module.exports = {
  plugins: {
    // Ships with Tailwind. Flattens nested rules, so phones without native CSS nesting get the same styles.
    'tailwindcss/nesting': {},
    tailwindcss: {},
    autoprefixer: {},
  },
};
