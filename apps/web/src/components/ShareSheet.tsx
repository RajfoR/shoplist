import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";

import { CloseIcon } from "./Icons";

export interface ShareSheetProps {
  listName: string;
  url: string;
  /** Tylko dla właściciela: nowy link, stary przestaje działać. */
  onResetLink?: () => void;
  onClose: () => void;
}

export function ShareSheet({ listName, url, onResetLink, onClose }: ShareSheetProps) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    // SVG jako data: URI. Ostry przy każdym rozmiarze, czytelny z rzutnika.
    void QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then((svg) => {
      if (!cancelled) setQr(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    // Fokus na samym oknie (czytnik ekranu czyta tytuł), bez obwódki na „X”.
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className="overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="share"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="share__head">
          <h2 id="share-title">Zaproś do listy</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Zamknij">
            <CloseIcon />
          </button>
        </div>
        <p className="share__lead">
          Zeskanuj aparatem telefonu. Każdy, kto ma ten kod, może dołączyć do „{listName}” i edytować listę.
        </p>
        <div className="share__qr">
          {qr ? <img src={qr} alt={`Kod QR z linkiem do listy ${listName}`} /> : <span className="share__qr-placeholder" />}
        </div>
        <div className="share__link">
          <input className="field" value={url} readOnly aria-label="Link do listy" onFocus={(e) => e.target.select()} />
          <button type="button" className="button button--secondary" onClick={copy}>
            {copied ? "Skopiowano" : "Kopiuj link"}
          </button>
        </div>
        {canShare && (
          <button
            type="button"
            className="text-button share__native"
            onClick={() => void navigator.share({ title: listName, url }).catch(() => undefined)}
          >
            Wyślij przez aplikację…
          </button>
        )}
        {onResetLink && (
          <div className="share__reset">
            {confirmReset ? (
              <>
                <p>Stary link i kod QR przestaną działać. Osoby, które już są na liście, zostają.</p>
                <div className="share__reset-actions">
                  <button type="button" className="text-button text-button--small" onClick={() => setConfirmReset(false)}>
                    Anuluj
                  </button>
                  <button
                    type="button"
                    className="button button--danger button--small"
                    onClick={() => {
                      setConfirmReset(false);
                      setCopied(false);
                      onResetLink();
                    }}
                  >
                    Utwórz nowy link
                  </button>
                </div>
              </>
            ) : (
              <button type="button" className="text-button text-button--small" onClick={() => setConfirmReset(true)}>
                Wygeneruj nowy link
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
