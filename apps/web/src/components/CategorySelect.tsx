import type { Category } from "@shoplist/api-client";
import { CATEGORIES, categoryInfo } from "@shoplist/core";

export interface CategorySelectProps {
  value: Category;
  onChange: (category: Category) => void;
  /** compact: samo emoji (formularz dodawania), full: emoji + nazwa (edycja). */
  variant?: "compact" | "full";
  disabled?: boolean;
}

/**
 * Wybór kategorii na natywnym <select>. Na telefonie otwiera systemowy wybierak,
 * który jest duży, wygodny i dostępny, bez pisania własnej listy rozwijanej.
 */
export function CategorySelect({ value, onChange, variant = "full", disabled }: CategorySelectProps) {
  const info = categoryInfo(value);
  const select = (
    <select
      className={variant === "compact" ? "category-pick__select" : "field category-select"}
      value={value}
      onChange={(e) => onChange(e.target.value as Category)}
      aria-label={`Kategoria: ${info.label}`}
      disabled={disabled}
    >
      {CATEGORIES.map((c) => (
        <option key={c.id} value={c.id}>
          {c.emoji} {c.label}
        </option>
      ))}
    </select>
  );

  if (variant === "full") return select;

  // Wersja kompaktowa: widać tylko emoji, a przezroczysty <select> leży na wierzchu,
  // więc dotknięcie otwiera normalny wybierak z pełnymi nazwami.
  return (
    <span className="field category-pick" title={info.label}>
      <span aria-hidden>{info.emoji}</span>
      {select}
    </span>
  );
}
