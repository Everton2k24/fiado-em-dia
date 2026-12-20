export type Theme = "light" | "dark";

const THEME_KEY = "meucaixa-theme";

/** Tema que está valendo agora na tela (a classe `dark` no <html>). */
export function getCurrentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/** Aplica o tema na hora e guarda a escolha neste aparelho. */
export function setTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* armazenamento indisponível: o tema vale só nesta visita */
  }
}
