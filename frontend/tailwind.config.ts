import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        page: "var(--bg-page)",
        card: "var(--bg-card)",
        navy: "var(--navy)",
        teal: "var(--teal)",
        "teal-light": "var(--teal-light)",
        amber: "var(--amber)",
        "amber-light": "var(--amber-light)",
        danger: "var(--red)",
        "danger-light": "var(--red-light)",
        border: "var(--border)",
      },
      fontFamily: {
        sans: ["DM Sans", "sans-serif"],
        mono: ["DM Mono", "monospace"],
      },
      boxShadow: {
        card: "0 1px 4px rgba(0, 0, 0, 0.06)",
      },
      borderRadius: {
        card: "16px",
      },
      keyframes: {
        pulseRing: {
          "0%": { transform: "scale(1)", opacity: "0.5" },
          "100%": { transform: "scale(1.3)", opacity: "0" },
        },
        lowConfidence: {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(226, 75, 74, 0.1)" },
          "50%": { boxShadow: "0 0 0 4px rgba(226, 75, 74, 0.25)" },
        },
      },
      animation: {
        pulseRing: "pulseRing 1.4s ease-out infinite",
        lowConfidence: "lowConfidence 1.3s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
