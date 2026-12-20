import { useCallback, useEffect, useRef, useState } from "react";

/** Jak długo widać toast „Usunięto · Cofnij”. */
export const UNDO_MS = 5000;

/**
 * Usuwanie z „Cofnij” (toast „Usunięto: mleko · Cofnij”).
 *
 * Usunięcie idzie do serwera OD RAZU, więc u wszystkich produkt znika w tej samej chwili
 * (to aplikacja „na żywo”). Serwer trzyma go w koszu, a „Cofnij” go przywraca
 * (`restore`), też u wszystkich. Hook pilnuje tylko toasta: co pokazać i jak długo.
 */
export function useUndoableDelete<T extends { id: string }>(
  remove: (item: T) => void,
  restore: (item: T) => void,
  delayMs = UNDO_MS,
) {
  const [pending, setPending] = useState<T | null>(null);
  // Ref obok stanu: „Cofnij” czyta element bez efektów ubocznych w setState
  // (React w trybie Strict może wywołać funkcję z setState dwa razy).
  const pendingRef = useRef<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fns = useRef({ remove, restore });
  fns.current = { remove, restore };

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const removeWithUndo = useCallback(
    (item: T) => {
      clear();
      fns.current.remove(item);
      pendingRef.current = item;
      setPending(item);
      timer.current = setTimeout(() => {
        pendingRef.current = null;
        setPending(null);
      }, delayMs);
    },
    [clear, delayMs],
  );

  const undo = useCallback(() => {
    clear();
    const item = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    if (item) fns.current.restore(item);
  }, [clear]);

  useEffect(() => clear, [clear]);

  return { pending, remove: removeWithUndo, undo };
}
