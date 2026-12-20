import type { Category } from "@shoplist/api-client";
import { CATEGORIES, categoryInfo } from "@shoplist/core";

import { CategoryDot } from "./CategoryDot";

export interface CategorySelectProps {
  value: Category;
  onChange: (category: Category) => void;
  /** pill: mała pigułka z kolorem alejki i nazwą (formularz dodawania), full: pole formularza (edycja). */
  variant?: "pill" | "full";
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
      className={variant === "pill" ? "category-pill__select" : "field category-select"}
      value={value}
      onChange={(e) => onChange(e.target.value as Category)}
      aria-label={`Kategoria: ${info.label}`}
      disabled={disabled}
    >
      {CATEGORIES.map((c) => (
        <option key={c.id} value={c.id}>
          {c.label}
        </option>
      ))}
    </select>
  );

  if (variant === "full") return select;

  // Pigułka: widać kolor alejki i nazwę, a przezroczysty <select> leży na wierzchu,
  // więc dotknięcie otwiera normalny, systemowy wybierak z pełną listą.
  return (
    <span className="category-pill">
      <CategoryDot color={info.color} />
      <span className="category-pill__label" aria-hidden>
        {info.label}
      </span>
      <span className="category-pill__chevron" aria-hidden>
        ▾
      </span>
      {select}
    </span>
  );
}
