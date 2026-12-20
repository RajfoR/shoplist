import type { CSSProperties } from "react";

/**
 * „Zakładka alejki”: mały kolorowy znacznik kategorii, jak kolorowe karteczki
 * w zeszycie. Zastępuje emoji: wygląda tak samo na każdym telefonie, pasuje do
 * motywu kartki i nie konkuruje z czerwonym skreśleniem.
 */
export function CategoryDot({ color }: { color: string }) {
  return <span className="category-dot" style={{ "--cat": color } as CSSProperties} aria-hidden />;
}
