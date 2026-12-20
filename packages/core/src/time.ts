/**
 * „Kiedy zmieniona”: krótko i po polsku, tak samo na webie i w mobilce.
 * Bez Intl.RelativeTimeFormat, bo silnik JS w aplikacji na Androida (Hermes)
 * go nie obsługuje. Skróty „min” i „godz.” omijają polską odmianę
 * (1 minutę / 2 minuty / 5 minut), a „dni” jest poprawne dla każdej liczby od 2.
 */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const diffSec = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return "przed chwilą"; // także zegar telefonu lekko „w przyszłości”
  const minutes = Math.floor(diffSec / 60);
  if (minutes < 60) return `${minutes} min temu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} godz. temu`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "wczoraj";
  return `${days} dni temu`;
}

/**
 * Polska odmiana po liczbie: 1 osoba, 2–4 osoby, 5–21 osób, 22 osoby, 112 osób.
 * Reguła: 1 → one; końcówka 2–4 (ale nie 12–14) → few; reszta → many.
 */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const last = n % 10;
  const lastTwo = n % 100;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return few;
  return many;
}
