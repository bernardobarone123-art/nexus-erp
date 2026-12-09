import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        nexus: { DEFAULT: "#2165A5", deep: "#10477C", dark: "#0B3157", light: "#A9D2F2", mist: "#EAF3FB" },
        ink: { DEFAULT: "#0F1B2A", soft: "#4A5B70", faint: "#8796A8" },
        surface: { DEFAULT: "#FFFFFF", muted: "#F5F7FA", line: "#E3E8EF" },
        ok: "#1E8E5A", alert: "#C8372D",
      },
      fontFamily: { sans: ["var(--font-inter)", "system-ui", "sans-serif"], display: ["var(--font-jakarta)", "var(--font-inter)", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(16,71,124,.06), 0 4px 14px rgba(16,71,124,.05)" },
    },
  },
  plugins: [],
};
export default config;
