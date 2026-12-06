/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        /* Identidad de Marca — Clínica DOMA */
        background: "#f8faf9",
        surface: "#ffffff",
        "surface-dim": "#eef3f0",
        "surface-subtle": "#f6f9f7",
        outline: "#8a99a8",
        "outline-light": "#dce5e0",
        /* Cuidado & Confianza */
        primary: "#064e46",
        "primary-light": "#edf5f2",
        "primary-hover": "#043b35",
        /* Calma & Bienestar */
        sage: "#8eb19d",
        "sage-light": "#f1f6f3",
        "sage-dark": "#5f8570",
        /* Cálido & Humano */
        sand: "#d3a876",
        "sand-light": "#fbf5ee",
        "sand-dark": "#9c7242",
        /* Profesionalismo */
        secondary: "#4a586e",
        "secondary-light": "#f1f4f8",
        error: "#c81e3a",
        "error-light": "#fff1f2",
        warning: "#d3a876",
        "warning-light": "#fbf5ee",
        "on-surface": "#1b2a38",
        "on-surface-variant": "#4a586e",
        "on-surface-muted": "#64748b"
      },
      fontFamily: {
        body: ["Inter", "Open Sans", "sans-serif"],
        headline: ["Marcellus", "Inter", "serif"],
        display: ["Marcellus", "serif"]
      }
    }
  },
  plugins: [],
}
