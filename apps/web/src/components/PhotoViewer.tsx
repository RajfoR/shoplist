import { useEffect, useRef } from "react";

import { CloseIcon } from "./Icons";

export interface PhotoViewerProps {
  src: string;
  /** Nazwa produktu: podpis i tekst alternatywny dla czytnika ekranu. */
  name: string;
  onRemove?: () => void;
  onClose: () => void;
}

/** Zdjęcie produktu w powiększeniu. Escape albo klik w tło zamyka. */
export function PhotoViewer({ src, name, onRemove, onClose }: PhotoViewerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="overlay overlay--photo" onClick={onClose}>
      <figure
        className="photo-viewer"
        role="dialog"
        aria-modal="true"
        aria-label={`Zdjęcie: ${name}`}
        onClick={(e) => e.stopPropagation()}
      >
        <img src={src} alt={`Zdjęcie produktu ${name}`} />
        <figcaption className="photo-viewer__bar">
          <span className="photo-viewer__name">{name}</span>
          {onRemove && (
            <button type="button" className="text-button text-button--danger" onClick={onRemove}>
              Usuń zdjęcie
            </button>
          )}
          <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label="Zamknij">
            <CloseIcon />
          </button>
        </figcaption>
      </figure>
    </div>
  );
}
