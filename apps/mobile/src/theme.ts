import { useColorScheme } from "react-native";

// Te same wartości co w apps/web/src/styles.css (:root i tryb ciemny),
// żeby web i Android wyglądały spójnie. Jeden kolor akcentu (szmaragd):
// przyciski, odhaczenie, pasek postępu. Czerwony (marker) tylko do usuwania i błędów.
const light = {
  bg: "#f6f7f9",
  paper: "#ffffff",
  grid: "#eef0f3",
  ink: "#111827",
  muted: "#6b7280",
  line: "#e5e7eb",
  checkbox: "#c5c9d0",
  raised: "#ffffff", // wybrana opcja przełącznika nad tłem `grid`
  accent: "#059669",
  accentInk: "#ffffff",
  accentSoft: "#d1fae5",
  marker: "#dc2626",
  live: "#10b981",
  pending: "#d97706",
  focus: "#10b981",
};

const dark: typeof light = {
  bg: "#0b0c0e",
  paper: "#16181c",
  grid: "#1f2228",
  ink: "#f3f4f6",
  muted: "#9ca3af",
  line: "#2a2e35",
  checkbox: "#4b5160",
  raised: "#2a2e35",
  accent: "#10b981",
  accentInk: "#04150e",
  accentSoft: "rgba(16,185,129,0.16)",
  marker: "#f87171",
  live: "#34d399",
  pending: "#fbbf24",
  focus: "#34d399",
};

export type Colors = typeof light;

/** Paleta zgodna z trybem jasnym/ciemnym ustawionym w telefonie. */
export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}
