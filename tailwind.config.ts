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
        background: "var(--background)",
        foreground: "var(--foreground)",
        brand: {
          teal: "#0D9488",
          tealDark: "#0F766E",
          tealLight: "#14B8A6",
          mint: "#CCFBF1",
        },
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "Plus Jakarta Sans", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains)", "JetBrains Mono", "ui-monospace", "monospace"],
      },
      borderRadius: {
        glass: "20px",
        dock: "28px",
      },
      boxShadow: {
        "glass-card": "0 8px 24px rgba(15, 23, 42, 0.05)",
        "glass-dock": "0 12px 40px rgba(15, 23, 42, 0.14)",
        "teal-glow": "0 8px 20px rgba(13, 148, 136, 0.30)",
      },
    },
  },
  plugins: [],
};
export default config;
