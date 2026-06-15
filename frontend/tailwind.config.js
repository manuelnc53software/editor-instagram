/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}", "../remotion/src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Poppins", "Helvetica Neue", "Arial", "system-ui", "sans-serif"],
      },
      colors: {
        profesia: {
          orange: "#EF7A1E",
          "orange-600": "#D9670F",
          "orange-300": "#F6A862",
          navy: "#203E7F",
          "navy-600": "#28488C",
          "navy-900": "#16294F",
          dark: "#0B0E16",
        },
      },
      borderRadius: {
        profesia: "18px",
      },
    },
  },
  plugins: [],
};
