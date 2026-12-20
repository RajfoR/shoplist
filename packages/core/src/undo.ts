import { useCallback, useEffect, useRef, useState } from "react";

/** Ile czasu jest na „Cofnij”, zanim usunięcie naprawdę pójdzie do serwera. */
export const UNDO_MS = 5000;

/**
 * Usuwanie z możliwością cofnięcia (toast „Usunięto mleko · Cofnij”).
 *
 * Element od razu znika z ekranu (`pending`), ale do serwera trafia dopiero po
 * UNDO_MS. „Cofnij” w tym czasie po prostu anuluje licznik, więc nic nie trzeba
 * odtwarzać (zdjęcie i kolejność zostają). Kolejne usunięcie albo wyjście z ekranu
 * od razu zatwierdza poprzednie, żeby nic nie zginęło.
 */
export function useUndoableDelete<T extends { id: string }>(commit: (item: T) => void, delayMs = UNDO_MS) {
  const [pending, setPending] = useState<T | null>(null);
  const pendingRef = useRef<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commitRef = useRef(commit);
  commitRef.current = commit;

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const item = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    if (item) commitRef.current(item);
  }, []);

  const remove = useCallback(
    (item: T) => {
      flush();
      pendingRef.current = item;
      setPending(item);
      timer.current = setTimeout(flush, delayMs);
    },
    [flush, delayMs],
  );

  const undo = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pendingRef.current = null;
    setPending(null);
  }, []);

  // Wyjście z ekranu listy: zatwierdź usunięcie, zamiast je zgubić.
  useEffect(() => flush, [flush]);

  return { pending, remove, undo };
}
