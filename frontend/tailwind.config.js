/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#080c14",
          900: "#0d1220",
          800: "#111827",
        },
        gold: {
          100: "#f5e6c8",
          200: "#e8c98a",
          300: "#d4a853",
          400: "#c49a3c",
        },
        cream: "#e8d5b0",
      },
    },
  },
  plugins: [],
};
