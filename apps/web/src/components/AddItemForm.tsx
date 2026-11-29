import type { Category } from "@shoplist/api-client";
import { DEFAULT_CATEGORY, guessCategory } from "@shoplist/core";
import { useRef, useState, type FormEvent } from "react";

import { CategorySelect } from "./CategorySelect";

export interface AddItemFormProps {
  onAdd: (name: string, quantity: string | null, category: Category) => void;
  disabled?: boolean;
}

export function AddItemForm({ onAdd, disabled }: AddItemFormProps) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [category, setCategory] = useState<Category>(DEFAULT_CATEGORY);
  // Po ręcznym wyborze kategorii przestajemy ją zgadywać: wybór użytkownika wygrywa.
  const [categoryTouched, setCategoryTouched] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const changeName = (value: string) => {
    setName(value);
    if (!categoryTouched) setCategory(guessCategory(value));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(trimmed, quantity.trim() || null, category);
    setName("");
    setQuantity("");
    setCategory(DEFAULT_CATEGORY);
    setCategoryTouched(false);
    // Fokus zostaje w polu: dodawanie kilku rzeczy pod rząd bez dotykania ekranu.
    nameRef.current?.focus();
  };

  return (
    <form className="add-item" onSubmit={submit}>
      <CategorySelect
        variant="compact"
        value={category}
        onChange={(c) => {
          setCategory(c);
          setCategoryTouched(true);
        }}
        disabled={disabled}
      />
      <input
        ref={nameRef}
        className="field add-item__name"
        value={name}
        onChange={(e) => changeName(e.target.value)}
        placeholder="Co kupić?"
        aria-label="Co kupić?"
        maxLength={120}
        enterKeyHint="done"
        disabled={disabled}
      />
      <input
        className="field field--qty"
        value={quantity}
        onChange={(e) => setQuantity(e.target.value)}
        placeholder="ile?"
        aria-label="Ilość"
        maxLength={40}
        disabled={disabled}
      />
      <button type="submit" className="button" disabled={disabled || !name.trim()}>
        Dodaj
      </button>
    </form>
  );
}
