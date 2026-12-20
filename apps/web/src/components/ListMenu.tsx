import { useEffect, useRef, useState } from "react";

import { MoreIcon } from "./Icons";

export interface ListMenuProps {
  isOwner: boolean;
  onRename: () => void;
  /** Bez historii (pusta) pozycji nie ma. */
  onClearSuggestions?: () => void;
  onDeleteList: () => void;
}

/**
 * Menu „⋯” przy liście. Rzadkie i niebezpieczne akcje (usunięcie listy) są schowane
 * tutaj, a nie pod produktami, gdzie łatwo w nie trafić przypadkiem.
 */
export function ListMenu({ isOwner, onRename, onClearSuggestions, onDeleteList }: ListMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div className="menu" ref={rootRef}>
      <button
        type="button"
        className="icon-button"
        aria-label="Więcej opcji listy"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreIcon />
      </button>
      {open && (
        <div className="menu__popover" role="menu">
          <button type="button" role="menuitem" className="menu__item" onClick={choose(onRename)}>
            Zmień nazwę
          </button>
          {onClearSuggestions && (
            <button type="button" role="menuitem" className="menu__item" onClick={choose(onClearSuggestions)}>
              Wyczyść podpowiedzi
            </button>
          )}
          {isOwner && (
            <button type="button" role="menuitem" className="menu__item menu__item--danger" onClick={choose(onDeleteList)}>
              Usuń listę
            </button>
          )}
        </div>
      )}
    </div>
  );
}
