import type { Category } from "@shoplist/api-client";
import {
  categoryInfo,
  DEFAULT_CATEGORY,
  guessCategory,
  nameKey,
  parseItemInput,
  suggest,
  type Suggestion,
} from "@shoplist/core";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { CategoryDot } from "./CategoryDot";
import { CategorySelect } from "./CategorySelect";
import { CameraIcon } from "./Icons";
import { canTakePhoto, usePhotoInputs } from "./photoSource";

export interface AddItemFormProps {
  /** `photo` tylko wtedy, gdy użytkownik dołączył zdjęcie. */
  onAdd: (name: string, quantity: string | null, category: Category, photo?: File) => void;
  disabled?: boolean;
  /** Pokaż aparat w polu nazwy (lista obsługuje zdjęcia). */
  allowPhoto?: boolean;
  /** Historia listy: chipy „Często kupujesz” i autouzupełnianie. */
  suggestions?: Suggestion[];
  /** Nazwy produktów, które już czekają na liście (tych nie podpowiadamy). */
  onList?: string[];
}

export function AddItemForm({ onAdd, disabled, allowPhoto = false, suggestions = [], onList = [] }: AddItemFormProps) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [category, setCategory] = useState<Category>(DEFAULT_CATEGORY);
  // Po ręcznym wyborze kategorii przestajemy ją zgadywać: wybór użytkownika wygrywa.
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  // Na bieżąco: co aplikacja rozumie z wpisanego tekstu („2 kg pomidorów” → Pomidory · 2 kg).
  const parsed = parseItemInput(name);
  const single = parsed.length === 1 ? parsed[0]! : null;
  const chips = suggest(name, suggestions, onList);

  const changeName = (value: string) => {
    setName(value);
    if (!categoryTouched) {
      const items = parseItemInput(value);
      setCategory(items.length === 1 ? items[0]!.category : guessCategory(value));
    }
  };

  // Po dodaniu fokus zostaje w polu: kilka rzeczy pod rząd bez dotykania ekranu.
  const reset = () => {
    setName("");
    setQuantity("");
    setCategory(DEFAULT_CATEGORY);
    setCategoryTouched(false);
    setPhoto(null);
    nameRef.current?.focus();
  };

  // Chip dodaje produkt od razu, z ilością i kategorią z historii: dwa dotknięcia mniej.
  const addSuggestion = (s: Suggestion) => {
    onAdd(s.name, s.quantity, s.category);
    reset();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (parsed.length === 0) return;
    if (parsed.length > 1) {
      // Wklejona lista: każdy produkt z własną ilością i zgadniętą kategorią.
      for (const p of parsed) onAdd(p.name, p.quantity, p.category);
      reset();
      return;
    }
    const item = single!;
    // Ręcznie wpisana ilość wygrywa z rozpoznaną z tekstu.
    const qty = quantity.trim() || item.quantity;
    if (photo) onAdd(item.name, qty, category, photo);
    else onAdd(item.name, qty, category);
    reset();
  };

  return (
    <form className="add-item" onSubmit={submit}>
      {/* Kategoria nad polem, z nazwą: widać, co aplikacja zgadła („Mleko” → Nabiał),
          a w rzędzie z polem zostaje miejsce na nazwę produktu. */}
      <div className="add-item__tools">
        {parsed.length > 1 ? (
          <span className="add-item__preview" aria-live="polite">
            Dodasz {parsed.length} {parsed.length < 5 ? "produkty" : "produktów"}
          </span>
        ) : (
          <CategorySelect
            variant="pill"
            value={category}
            onChange={(c) => {
              setCategory(c);
              setCategoryTouched(true);
            }}
            disabled={disabled}
          />
        )}
        {single && (single.quantity || nameKey(single.name) !== nameKey(name)) && (
          <span className="add-item__preview" aria-live="polite">
            {single.name}
            {(quantity.trim() || single.quantity) && <span className="add-item__preview-qty">{quantity.trim() || single.quantity}</span>}
          </span>
        )}
        {chips.length > 0 && (
          <div className="suggestions" role="group" aria-label={name.trim() ? "Podpowiedzi" : "Często kupujesz"}>
            {!name.trim() && <span className="suggestions__label">Często:</span>}
            {chips.map((s) => (
              <button
                key={s.name}
                type="button"
                className="suggestion"
                // mousedown zamiast click nie zabiera fokusu z pola: klawiatura na telefonie zostaje.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addSuggestion(s)}
                disabled={disabled}
                aria-label={`Dodaj ${s.name}${s.quantity ? `, ${s.quantity}` : ""}`}
              >
                <CategoryDot color={categoryInfo(s.category).color} />
                {s.name}
                {s.quantity && <span className="suggestion__qty">{s.quantity}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="add-item__row">
        {/* Aparat siedzi w polu nazwy (jak w komunikatorach): nie zabiera miejsca w rzędzie. */}
        <div className={allowPhoto ? "add-item__name add-item__name--photo" : "add-item__name"}>
          <input
            ref={nameRef}
            className="field"
            value={name}
            onChange={(e) => changeName(e.target.value)}
            placeholder="np. 2 kg jabłek"
            aria-label="Co kupić?"
            maxLength={600}
            enterKeyHint="done"
            disabled={disabled}
          />
          {allowPhoto && (
            <PhotoAttach
              photo={photo}
              disabled={disabled}
              onChange={(file) => {
                setPhoto(file);
                nameRef.current?.focus();
              }}
            />
          )}
        </div>
        <input
          className="field field--qty"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder={single?.quantity ?? "ile?"}
          aria-label="Ilość"
          maxLength={40}
          disabled={disabled}
        />
        {/* Na telefonie „+” zamiast „Dodaj” (jak w mobilce): więcej miejsca na nazwę. */}
        <button type="submit" className="button add-item__submit" disabled={disabled || parsed.length === 0} aria-label="Dodaj">
          <span className="add-item__submit-text">Dodaj</span>
          <span className="add-item__submit-plus" aria-hidden>
            +
          </span>
        </button>
      </div>
    </form>
  );
}

interface PhotoAttachProps {
  photo: File | null;
  disabled?: boolean;
  onChange: (file: File | null) => void;
}

/**
 * Bez zdjęcia: ikona aparatu. Na telefonie pyta „Zrób zdjęcie / Z galerii” (jak mobilka),
 * na laptopie od razu otwiera wybór pliku. Ze zdjęciem: miniatura, której kliknięcie je odpina.
 */
function PhotoAttach({ photo, disabled, onChange }: PhotoAttachProps) {
  const preview = usePreviewUrl(photo);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { inputs, openCamera, openGallery } = usePhotoInputs(onChange, "Zdjęcie do nowego produktu");

  // Menu zamyka klik poza nim i Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  if (photo) {
    return (
      <button
        type="button"
        className="add-item__attach add-item__attach--photo"
        onClick={() => onChange(null)}
        aria-label="Usuń dołączone zdjęcie"
        title="Usuń dołączone zdjęcie"
      >
        {preview && <img src={preview} alt="" />}
      </button>
    );
  }

  const pick = (open: () => void) => {
    setMenuOpen(false);
    open();
  };

  return (
    <div ref={menuRef}>
      {inputs}
      <button
        type="button"
        className="add-item__attach"
        onClick={() => (canTakePhoto() ? setMenuOpen((v) => !v) : openGallery())}
        disabled={disabled}
        aria-label="Dołącz zdjęcie"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title="Dołącz zdjęcie"
      >
        <CameraIcon />
      </button>
      {menuOpen && (
        <div className="photo-menu" role="menu" aria-label="Zdjęcie produktu">
          <button type="button" role="menuitem" className="photo-menu__item" onClick={() => pick(openCamera)}>
            Zrób zdjęcie
          </button>
          <button type="button" role="menuitem" className="photo-menu__item" onClick={() => pick(openGallery)}>
            Z galerii
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Lokalny podgląd wybranego pliku. `blob:` URL wskazuje na plik w pamięci przeglądarki,
 * więc nic nie idzie na serwer, zanim użytkownik kliknie „Dodaj”. Po zmianie pliku
 * zwalniamy stary URL, żeby nie trzymać obrazka w pamięci.
 */
function usePreviewUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== "function") {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}
